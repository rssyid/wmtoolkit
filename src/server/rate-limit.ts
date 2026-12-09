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

interface BucketEntry {
  count: number;
  resetAt: number;
}

const DEFAULT_MAX_ENTRIES = 5000;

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

const globalForRateLimit = globalThis as unknown as {
  rateLimiterStore?: RateLimiterStore;
};

const defaultStore: RateLimiterStore =
  globalForRateLimit.rateLimiterStore ?? new InMemoryRateLimiterStore(DEFAULT_MAX_ENTRIES);
globalForRateLimit.rateLimiterStore = defaultStore;

export function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  nowMs?: number
): RateLimitResult {
  return defaultStore.check(key, config, nowMs);
}

export function resetRateLimit(key: string): void {
  defaultStore.reset(key);
}

export function clearAllRateLimitsForTest(): void {
  defaultStore.clear();
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
