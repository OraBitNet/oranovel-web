/** Idempotency keys for write requests.
 *
 * A key is derived from the request signature so a retried write after a token
 * refresh reuses the same key and the server deduplicates it. Keys are dropped
 * on success and swept after five minutes so a long session does not grow one
 * entry per failed write.
 */

const TTL_MS = 5 * 60 * 1000;
const keys = new Map<string, { key: string; at: number }>();

function randomKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function idempotencyKey(signature: string): string {
  const now = Date.now();
  for (const [sig, entry] of keys) {
    if (now - entry.at > TTL_MS) keys.delete(sig);
  }
  const hit = keys.get(signature);
  if (hit) return hit.key;
  const key = randomKey();
  keys.set(signature, { key, at: now });
  return key;
}

export function clearIdempotencyKey(signature: string): void {
  keys.delete(signature);
}
