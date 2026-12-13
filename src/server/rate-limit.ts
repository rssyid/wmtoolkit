export interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
}

export interface RateLimiterStore {
  check(key: string, config: RateLimitConfig, nowMs?: number): RateLimitResult;
  reset(key: string): void;
  clear(): void;
  size(): number;
}

export interface AsyncRateLimiterStore {
  check(key: string, config: RateLimitConfig, nowMs?: number): Promise<RateLimitResult>;
  reset(key: string): Promise<void>;
  clear(): Promise<void>;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

interface PostgresBucketRow {
  count: number | bigint | string;
  resetAt: Date | string;
}

export interface PostgresRateLimitExecutor {
  upsertBucket(params: {
    key: string;
    limit: number;
    now: Date;
    nextResetAt: Date;
  }): Promise<PostgresBucketRow | null>;
  deleteBucket(key: string): Promise<void>;
  deleteExpiredBuckets?(now: Date): Promise<void>;
}

const DEFAULT_MAX_ENTRIES = 5000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

export class InMemoryRateLimiterStore implements RateLimiterStore {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly maxEntries: number;

  constructor(maxEntries = DEFAULT_MAX_ENTRIES) {
    this.maxEntries = Math.max(10, maxEntries);
  }

  private evictExpired(nowMs: number): void {
    for (const [key, entry] of this.buckets.entries()) {
      if (entry.resetAt <= nowMs) {
        this.buckets.delete(key);
      }
    }
  }

  check(key: string, config: RateLimitConfig, nowMs = Date.now()): RateLimitResult {
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= nowMs) {
      if (!existing && this.buckets.size >= this.maxEntries) {
        this.evictExpired(nowMs);
        while (this.buckets.size >= this.maxEntries) {
          const oldestKey = this.buckets.keys().next().value;
          if (oldestKey === undefined) break;
          this.buckets.delete(oldestKey);
        }
      }

      const resetAt = nowMs + config.windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        remaining: Math.max(0, config.limit - 1),
        retryAfterSeconds: Math.max(1, Math.ceil(config.windowMs / 1000)),
        resetAt,
      };
    }

    if (existing.count >= config.limit) {
      const retryAfterMs = Math.max(0, existing.resetAt - nowMs);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        resetAt: existing.resetAt,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, config.limit - existing.count),
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
      resetAt: existing.resetAt,
    };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  clear(): void {
    this.buckets.clear();
  }

  size(): number {
    return this.buckets.size;
  }
}

async function createPrismaRateLimitExecutor(): Promise<PostgresRateLimitExecutor | null> {
  if (!process.env.DATABASE_URL) return null;
  const { db } = await import("@/server/db");

  return {
    async upsertBucket({ key, limit, now, nextResetAt }) {
      const capCount = Math.max(1, Math.floor(limit)) + 1;
      const rows = await db.$queryRaw<PostgresBucketRow[]>`
        INSERT INTO "rate_limit_buckets" ("key", "count", "resetAt", "updatedAt")
        VALUES (${key}, 1, ${nextResetAt}, ${now})
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE
            WHEN "rate_limit_buckets"."resetAt" <= ${now} THEN 1
            ELSE LEAST("rate_limit_buckets"."count" + 1, ${capCount}::integer)
          END,
          "resetAt" = CASE
            WHEN "rate_limit_buckets"."resetAt" <= ${now} THEN ${nextResetAt}
            ELSE "rate_limit_buckets"."resetAt"
          END,
          "updatedAt" = ${now}
        RETURNING "count", "resetAt"
      `;
      return rows[0] ?? null;
    },
    async deleteBucket(key) {
      await db.rateLimitBucket.deleteMany({ where: { key } });
    },
    async deleteExpiredBuckets(now) {
      await db.rateLimitBucket.deleteMany({
        where: { resetAt: { lte: now } },
      });
    },
  };
}

export class PostgresRateLimiterStore implements AsyncRateLimiterStore {
  private readonly fallback: InMemoryRateLimiterStore;
  private readonly customExecutor?: PostgresRateLimitExecutor;
  private lastCleanupMs = 0;
  private hasLoggedFallbackWarning = false;

  constructor(options?: {
    fallback?: InMemoryRateLimiterStore;
    executor?: PostgresRateLimitExecutor;
  }) {
    this.fallback = options?.fallback ?? new InMemoryRateLimiterStore(DEFAULT_MAX_ENTRIES);
    this.customExecutor = options?.executor;
  }

  private async resolveExecutor(): Promise<PostgresRateLimitExecutor | null> {
    if (this.customExecutor) return this.customExecutor;
    if (process.env.NODE_ENV === "test" || !process.env.DATABASE_URL) {
      return null;
    }
    return createPrismaRateLimitExecutor();
  }

  private warnFallbackOnce(error: unknown): void {
    if (this.hasLoggedFallbackWarning) return;
    this.hasLoggedFallbackWarning = true;
    console.warn(
      "Rate-limiter PostgreSQL tidak tersedia, beralih sementara ke penyimpanan memori:",
      error instanceof Error ? error.message : String(error)
    );
  }

  private scheduleOpportunisticCleanup(
    executor: PostgresRateLimitExecutor,
    nowMs: number,
    now: Date
  ): void {
    if (!executor.deleteExpiredBuckets) return;
    if (nowMs - this.lastCleanupMs < CLEANUP_INTERVAL_MS) return;
    this.lastCleanupMs = nowMs;
    void executor.deleteExpiredBuckets(now).catch(() => {
      // Abaikan kegagalan pembersihan berkala agar tidak mengganggu permintaan utama.
    });
  }

  async check(
    key: string,
    config: RateLimitConfig,
    nowMs = Date.now()
  ): Promise<RateLimitResult> {
    const safeLimit = Math.max(1, Math.floor(config.limit));
    const safeWindowMs = Math.max(1000, Math.floor(config.windowMs));
    const normalizedConfig: RateLimitConfig = {
      limit: safeLimit,
      windowMs: safeWindowMs,
    };

    try {
      const executor = await this.resolveExecutor();
      if (!executor) {
        return this.fallback.check(key, normalizedConfig, nowMs);
      }

      const now = new Date(nowMs);
      const nextResetAt = new Date(nowMs + safeWindowMs);
      const row = await executor.upsertBucket({
        key,
        limit: safeLimit,
        now,
        nextResetAt,
      });

      if (!row) {
        return this.fallback.check(key, normalizedConfig, nowMs);
      }

      this.scheduleOpportunisticCleanup(executor, nowMs, now);

      const count = Number(row.count);
      const resetAtMs =
        row.resetAt instanceof Date
          ? row.resetAt.getTime()
          : new Date(row.resetAt).getTime();
      const effectiveResetAt = Number.isFinite(resetAtMs)
        ? resetAtMs
        : nowMs + safeWindowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(Math.max(0, effectiveResetAt - nowMs) / 1000)
      );
      const allowed = count <= safeLimit;

      return {
        allowed,
        remaining: allowed ? Math.max(0, safeLimit - count) : 0,
        retryAfterSeconds,
        resetAt: effectiveResetAt,
      };
    } catch (error: unknown) {
      this.warnFallbackOnce(error);
      return this.fallback.check(key, normalizedConfig, nowMs);
    }
  }

  async reset(key: string): Promise<void> {
    this.fallback.reset(key);
    try {
      const executor = await this.resolveExecutor();
      if (executor) {
        await executor.deleteBucket(key);
      }
    } catch (error: unknown) {
      this.warnFallbackOnce(error);
    }
  }

  async clear(): Promise<void> {
    this.fallback.clear();
  }
}

const globalForRateLimit = globalThis as unknown as {
  rateLimiterMemoryStore?: InMemoryRateLimiterStore;
  rateLimiterStore?: AsyncRateLimiterStore;
  rateLimitForceMemoryForTest?: boolean;
};

const defaultMemoryStore: InMemoryRateLimiterStore =
  globalForRateLimit.rateLimiterMemoryStore ??
  new InMemoryRateLimiterStore(DEFAULT_MAX_ENTRIES);
globalForRateLimit.rateLimiterMemoryStore = defaultMemoryStore;

const defaultStore: AsyncRateLimiterStore =
  globalForRateLimit.rateLimiterStore ??
  new PostgresRateLimiterStore({ fallback: defaultMemoryStore });
globalForRateLimit.rateLimiterStore = defaultStore;

export async function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  nowMs?: number
): Promise<RateLimitResult> {
  if (globalForRateLimit.rateLimitForceMemoryForTest) {
    return defaultMemoryStore.check(key, config, nowMs);
  }
  return defaultStore.check(key, config, nowMs);
}

export async function resetRateLimit(key: string): Promise<void> {
  if (globalForRateLimit.rateLimitForceMemoryForTest) {
    defaultMemoryStore.reset(key);
    return;
  }
  await defaultStore.reset(key);
}

export function clearAllRateLimitsForTest(): void {
  globalForRateLimit.rateLimitForceMemoryForTest = true;
  defaultMemoryStore.clear();
}

export function restoreRateLimitStoreAfterTest(): void {
  globalForRateLimit.rateLimitForceMemoryForTest = false;
  defaultMemoryStore.clear();
}

function firstForwardedIp(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  if (!first || first.length > 64) return null;
  // Hanya izinkan karakter alamat IPv4/IPv6 yang valid (termasuk zone/bracket sederhana)
  if (!/^[0-9a-fA-F:.\[\]]+$/.test(first)) return null;
  return first;
}

type HeaderReadable =
  | Request
  | { headers: { get(name: string): string | null } }
  | { get(name: string): string | null };

function resolveHeaders(source: HeaderReadable): { get(name: string): string | null } {
  if ("headers" in source && source.headers && typeof source.headers.get === "function") {
    return source.headers;
  }
  return source as { get(name: string): string | null };
}

/**
 * Mengekstrak alamat IP klien dengan membatasi kepercayaan header proxy:
 * - Di Vercel (`VERCEL === "1"`), percaya `x-vercel-forwarded-for` serta header proxy standar.
 * - Di Cloudflare (`TRUST_CLOUDFLARE_PROXY === "1"` atau `CF_PAGES === "1"`), percaya `cf-connecting-ip` serta header proxy standar.
 * - Di luar Vercel dan Cloudflare, hanya percaya `x-real-ip` / `x-forwarded-for` jika `TRUST_PROXY_HEADERS === "1"` aktif eksplisit; jika tidak, kembalikan `"unknown"`.
 */
export function extractClientIp(
  req: HeaderReadable,
  env: Record<string, string | undefined> = process.env
): string {
  const headers = resolveHeaders(req);
  const isVercel = env.VERCEL === "1";
  const isCloudflare = env.TRUST_CLOUDFLARE_PROXY === "1" || env.CF_PAGES === "1";
  const trustProxyHeaders = env.TRUST_PROXY_HEADERS === "1";

  if (isVercel) {
    const vercelForwarded = firstForwardedIp(headers.get("x-vercel-forwarded-for"));
    if (vercelForwarded) return vercelForwarded;
  }

  if (isCloudflare) {
    const cfConnectingIp = firstForwardedIp(headers.get("cf-connecting-ip"));
    if (cfConnectingIp) return cfConnectingIp;
  }

  if (isVercel || isCloudflare || trustProxyHeaders) {
    const realIp = firstForwardedIp(headers.get("x-real-ip"));
    if (realIp) return realIp;

    const forwarded = firstForwardedIp(headers.get("x-forwarded-for"));
    if (forwarded) return forwarded;
  }

  return "unknown";
}
