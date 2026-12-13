import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  InMemoryRateLimiterStore,
  PostgresRateLimiterStore,
  checkRateLimit,
  clearAllRateLimitsForTest,
  extractClientIp,
  resetRateLimit,
} from "@/server/rate-limit";

describe("rate-limit", () => {
  beforeEach(() => {
    clearAllRateLimitsForTest();
  });

  it("mengizinkan permintaan sampai batas limit lalu memblokir pada permintaan berikutnya", async () => {
    const t0 = 1_700_000_000_000;
    const cfg = { limit: 3, windowMs: 60_000 };

    const r1 = await checkRateLimit("ip:1.1.1.1", cfg, t0);
    const r2 = await checkRateLimit("ip:1.1.1.1", cfg, t0 + 100);
    const r3 = await checkRateLimit("ip:1.1.1.1", cfg, t0 + 200);
    const r4 = await checkRateLimit("ip:1.1.1.1", cfg, t0 + 300);

    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 2);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 1);
    assert.equal(r3.allowed, true);
    assert.equal(r3.remaining, 0);
    assert.equal(r4.allowed, false);
    assert.equal(r4.remaining, 0);
    assert.ok(r4.retryAfterSeconds >= 59);
  });

  it("mereset hitungan otomatis setelah jendela waktu berakhir", async () => {
    const t0 = 1_700_000_000_000;
    const cfg = { limit: 2, windowMs: 10_000 };

    await checkRateLimit("user:abc", cfg, t0);
    await checkRateLimit("user:abc", cfg, t0 + 1000);
    const blocked = await checkRateLimit("user:abc", cfg, t0 + 2000);
    assert.equal(blocked.allowed, false);

    const afterWindow = await checkRateLimit("user:abc", cfg, t0 + 10_001);
    assert.equal(afterWindow.allowed, true);
    assert.equal(afterWindow.remaining, 1);
  });

  it("mendukung reset manual saat login berhasil dan mengisolasi lockout per kombinasi email+IP", async () => {
    const t0 = 1_700_000_000_000;
    const cfg = { limit: 2, windowMs: 60_000 };

    const attackerKey = "login:email-ip:admin@pt.co.id:203.0.113.99";
    const legitimateKey = "login:email-ip:admin@pt.co.id:198.51.100.10";

    await checkRateLimit(attackerKey, cfg, t0);
    await checkRateLimit(attackerKey, cfg, t0 + 50);
    assert.equal((await checkRateLimit(attackerKey, cfg, t0 + 100)).allowed, false);

    // IP sah tidak ikut terkunci saat IP penyerang memicu batas login
    const legitimateAttempt = await checkRateLimit(legitimateKey, cfg, t0 + 120);
    assert.equal(legitimateAttempt.allowed, true);
    assert.equal(legitimateAttempt.remaining, 1);

    await resetRateLimit(attackerKey);
    const afterReset = await checkRateLimit(attackerKey, cfg, t0 + 200);
    assert.equal(afterReset.allowed, true);
    assert.equal(afterReset.remaining, 1);
  });

  it("melakukan eviksi entri saat kapasitas maksimum store in-memory tercapai", () => {
    const store = new InMemoryRateLimiterStore(10);
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 15; i++) {
      store.check(`k-${i}`, { limit: 5, windowMs: 60_000 }, t0 + i);
    }

    assert.equal(store.size(), 10);
  });

  it("menggunakan executor PostgreSQL atomik dan fallback aman ke memori jika DB gagal", async () => {
    const dbBuckets = new Map<string, { count: number; resetAt: Date }>();
    const pgStore = new PostgresRateLimiterStore({
      executor: {
        async upsertBucket({ key, limit, now, nextResetAt }) {
          const existing = dbBuckets.get(key);
          if (!existing || existing.resetAt.getTime() <= now.getTime()) {
            const next = { count: 1, resetAt: nextResetAt };
            dbBuckets.set(key, next);
            return next;
          }
          const updated = {
            count: Math.min(existing.count + 1, limit + 1),
            resetAt: existing.resetAt,
          };
          dbBuckets.set(key, updated);
          return updated;
        },
        async deleteBucket(key) {
          dbBuckets.delete(key);
        },
      },
    });

    const t0 = 1_700_000_000_000;
    const cfg = { limit: 2, windowMs: 30_000 };

    const r1 = await pgStore.check("login:ip:10.0.0.1", cfg, t0);
    const r2 = await pgStore.check("login:ip:10.0.0.1", cfg, t0 + 100);
    const r3 = await pgStore.check("login:ip:10.0.0.1", cfg, t0 + 200);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);
    assert.equal(r3.allowed, false);

    await pgStore.reset("login:ip:10.0.0.1");
    const r4 = await pgStore.check("login:ip:10.0.0.1", cfg, t0 + 300);
    assert.equal(r4.allowed, true);

    const failingStore = new PostgresRateLimiterStore({
      executor: {
        async upsertBucket() {
          throw new Error("Koneksi DB terputus");
        },
        async deleteBucket() {
          throw new Error("Koneksi DB terputus");
        },
      },
    });

    const f1 = await failingStore.check("fallback:key", { limit: 1, windowMs: 10_000 }, t0);
    const f2 = await failingStore.check("fallback:key", { limit: 1, windowMs: 10_000 }, t0 + 50);
    assert.equal(f1.allowed, true);
    assert.equal(f2.allowed, false);
  });

  it("mengekstrak IP klien dengan membatasi kepercayaan header proxy sesuai environment", () => {
    const reqAllHeaders = new Request("http://localhost/api/auth/callback/credentials", {
      headers: {
        "x-vercel-forwarded-for": "192.0.2.10, 10.0.0.1",
        "cf-connecting-ip": "198.51.100.20",
        "x-real-ip": "198.51.100.30",
        "x-forwarded-for": "203.0.113.40",
      },
    });

    // Di luar Vercel dan Cloudflare tanpa TRUST_PROXY_HEADERS=1: seluruh header proxy diabaikan -> "unknown"
    assert.equal(extractClientIp(reqAllHeaders, {}), "unknown");
    assert.equal(extractClientIp(reqAllHeaders, { TRUST_PROXY_HEADERS: "0" }), "unknown");

    // Jika TRUST_PROXY_HEADERS=1 eksplisit di luar Vercel/Cloudflare: percaya x-real-ip / x-forwarded-for, bukan header platform
    assert.equal(
      extractClientIp(reqAllHeaders, { TRUST_PROXY_HEADERS: "1" }),
      "198.51.100.30"
    );

    // Di Vercel: percaya x-vercel-forwarded-for
    assert.equal(extractClientIp(reqAllHeaders, { VERCEL: "1" }), "192.0.2.10");

    // Di Cloudflare: percaya cf-connecting-ip
    assert.equal(
      extractClientIp(reqAllHeaders, { TRUST_CLOUDFLARE_PROXY: "1" }),
      "198.51.100.20"
    );

    const reqReal = new Request("http://localhost/api/auth/callback/credentials", {
      headers: {
        "x-real-ip": "198.51.100.30",
        "x-forwarded-for": "203.0.113.40",
      },
    });
    assert.equal(extractClientIp(reqReal, {}), "unknown");
    assert.equal(extractClientIp(reqReal, { TRUST_PROXY_HEADERS: "1" }), "198.51.100.30");

    const reqForwarded = new Request("http://localhost/api/auth/callback/credentials", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    assert.equal(extractClientIp(reqForwarded, {}), "unknown");
    assert.equal(extractClientIp(reqForwarded, { TRUST_PROXY_HEADERS: "1" }), "203.0.113.10");

    const reqSpoofedGarbage = new Request("http://localhost/api/auth/callback/credentials", {
      headers: { "x-forwarded-for": "not an ip! <script>" },
    });
    assert.equal(extractClientIp(reqSpoofedGarbage, { TRUST_PROXY_HEADERS: "1" }), "unknown");

    const reqUnknown = new Request("http://localhost/api/auth/callback/credentials");
    assert.equal(extractClientIp(reqUnknown, { TRUST_PROXY_HEADERS: "1" }), "unknown");
  });
});
