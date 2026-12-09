const DEFAULT_WARN_THRESHOLD_MS = 500;

function resolveWarnThresholdMs(): number {
  const raw = process.env.PERF_WARN_THRESHOLD_MS;
  if (raw) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return DEFAULT_WARN_THRESHOLD_MS;
}

function sanitizeMetricName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "op";
}

export async function measureServerTiming<T>(
  metricName: string,
  fn: () => Promise<T>
): Promise<{ result: T; durationMs: number; headerValue: string }> {
  const startedAt = performance.now();
  const result = await fn();
  const durationMs = Math.max(0, Math.round((performance.now() - startedAt) * 10) / 10);
  const safeName = sanitizeMetricName(metricName);
  const threshold = resolveWarnThresholdMs();

  if (durationMs > threshold) {
    console.warn(`[PERF-SLOW] ${safeName} selesai dalam ${durationMs}ms (batas ${threshold}ms)`);
  }

  return {
    result,
    durationMs,
    headerValue: `${safeName};dur=${durationMs}`,
  };
}
