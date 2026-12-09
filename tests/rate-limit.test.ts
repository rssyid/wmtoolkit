import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  InMemoryRateLimiterStore,
  checkRateLimit,
  clearAllRateLimitsForTest,
  extractClientIp,
  resetRateLimit,
} from "@/server/rate-limit";

describe("rate-limit", () => {
  beforeEach(() => {
    clearAllRateLimitsForTest();
  });

  it("mengizinkan permintaan sampai batas limit lalu memblokir pada permintaan berikutnya", () => {
    const t0 = 1_700_000_000_000;
    const cfg = { limit: 3, windowMs: 60_000 };

    const r1 = checkRateLimit("ip:1.1.1.1", cfg, t0);
    const r2 = checkRateLimit("ip:1.1.1.1", cfg, t0 + 100);
    const r3 = checkRateLimit("ip:1.1.1.1", cfg, t0 + 200);
    const r4 = checkRateLimit("ip:1.1.1.1", cfg, t0 + 300);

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

  it("mereset hitungan otomatis setelah jendela waktu berakhir", () => {
    const t0 = 1_700_000_000_000;
    const cfg = { limit: 2, windowMs: 10_000 };

    checkRateLimit("user:abc", cfg, t0);
    checkRateLimit("user:abc", cfg, t0 + 1000);
    const blocked = checkRateLimit("user:abc", cfg, t0 + 2000);
    assert.equal(blocked.allowed, false);

    const afterWindow = checkRateLimit("user:abc", cfg, t0 + 10_001);
    assert.equal(afterWindow.allowed, true);
    assert.equal(afterWindow.remaining, 1);
  });

  it("mendukung reset manual saat login berhasil", () => {
    const t0 = 1_700_000_000_000;
    const cfg = { limit: 2, windowMs: 60_000 };

    checkRateLimit("login:email:a@b.com", cfg, t0);
    checkRateLimit("login:email:a@b.com", cfg, t0 + 50);
    assert.equal(checkRateLimit("login:email:a@b.com", cfg, t0 + 100).allowed, false);

    resetRateLimit("login:email:a@b.com");
    const afterReset = checkRateLimit("login:email:a@b.com", cfg, t0 + 200);
    assert.equal(afterReset.allowed, true);
    assert.equal(afterReset.remaining, 1);
  });

  it("melakukan eviksi entri saat kapasitas maksimum store tercapai", () => {
    const store = new InMemoryRateLimiterStore(10);
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 15; i++) {
      store.check(`k-${i}`, { limit: 5, windowMs: 60_000 }, t0 + i);
    }

    assert.equal(store.size(), 10);
  });

  it("mengekstrak IP klien dari x-forwarded-for atau x-real-ip", () => {
    const req1 = new Request("http://localhost/api/auth/callback/credentials", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    assert.equal(extractClientIp(req1), "203.0.113.10");

    const req2 = new Request("http://localhost/api/auth/callback/credentials", {
      headers: { "x-real-ip": "198.51.100.42" },
    });
    assert.equal(extractClientIp(req2), "198.51.100.42");

    const req3 = new Request("http://localhost/api/auth/callback/credentials");
    assert.equal(extractClientIp(req3), "unknown");
  });
});
