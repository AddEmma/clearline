interface RateLimitBucket {
  timestamps: number[];
}

const MAX_BUCKETS = 5000;
const globalForRateLimit = globalThis as unknown as {
  __vitaraRateLimitBuckets?: Map<string, RateLimitBucket>;
};

function getBuckets(): Map<string, RateLimitBucket> {
  if (!globalForRateLimit.__vitaraRateLimitBuckets) {
    globalForRateLimit.__vitaraRateLimitBuckets = new Map();
  }
  return globalForRateLimit.__vitaraRateLimitBuckets;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function pruneMap(
  buckets: Map<string, RateLimitBucket>,
  now: number,
  maxWindowMs: number
): void {
  const cutoff = now - maxWindowMs;
  for (const [key, bucket] of buckets) {
    const fresh = bucket.timestamps.filter((ts) => ts > cutoff);
    if (fresh.length === 0) {
      buckets.delete(key);
    } else if (fresh.length !== bucket.timestamps.length) {
      bucket.timestamps = fresh;
    }
  }
  while (buckets.size > MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

export function checkRateLimit(
  request: Request,
  options: { bucket: string; max: number; windowMs: number }
): { ok: true } | { ok: false; retryAfterSec: number } {
  const { bucket, max, windowMs } = options;
  const now = Date.now();
  const buckets = getBuckets();

  if (buckets.size > MAX_BUCKETS) {
    pruneMap(buckets, now, windowMs);
  }

  const key = `${bucket}:${getClientIp(request)}`;
  const cutoff = now - windowMs;
  const existing = buckets.get(key);
  const recent = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (recent.length >= max) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return { ok: false, retryAfterSec };
  }

  recent.push(now);
  // Refresh insertion order so active keys are not evicted before stale ones
  buckets.delete(key);
  buckets.set(key, { timestamps: recent });
  return { ok: true };
}

export function resetRateLimitsForTests(): void {
  globalForRateLimit.__vitaraRateLimitBuckets?.clear();
}
