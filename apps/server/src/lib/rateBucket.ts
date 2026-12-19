type Bucket = { tokens: number; at: number };
const buckets = new Map<string, Bucket>();

/** Seconds to wait, or 0 when the call may go through. */
export function waitFor(key: string, perSecond: number, burst: number): number {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { tokens: burst, at: now };
  bucket.tokens = Math.min(burst, bucket.tokens + ((now - bucket.at) / 1000) * perSecond);
  bucket.at = now;
  buckets.set(key, bucket);
  if (bucket.tokens < 1) return Math.ceil((1 - bucket.tokens) / perSecond);
  bucket.tokens -= 1;
  return 0;
}

setInterval(() => {
  const old = Date.now() - 60_000;
  for (const [key, bucket] of buckets) if (bucket.at < old) buckets.delete(key);
}, 60_000).unref();
