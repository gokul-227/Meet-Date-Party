// Small in-process LRU with TTL, stale-while-revalidate and request coalescing, for PUBLIC data only (never put
// viewer-specific results in here). Render free has ~0.1 CPU: one Neon round trip saved per anonymous page view
// matters more than a few seconds of freshness.
type Entry<V> = { at: number; value: V };

export class TtlCache<V> {
  private map = new Map<string, Entry<V>>();
  private inflight = new Map<string, Promise<V>>();
  constructor(
    private ttlMs: number,
    private max = 500,
    /** Past ttl but within this window the stale value is served while one refresh runs in the background. */
    private staleMs = ttlMs * 5,
  ) {}

  get size() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  private set(key: string, value: V) {
    this.map.delete(key);
    this.map.set(key, { at: Date.now(), value });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
  }

  private refresh(key: string, load: () => Promise<V>, cacheIf: (v: V) => boolean): Promise<V> {
    let p = this.inflight.get(key);
    if (!p) {
      p = load()
        .then((v) => {
          if (cacheIf(v)) this.set(key, v);
          return v;
        })
        .finally(() => this.inflight.delete(key));
      this.inflight.set(key, p);
    }
    return p;
  }

  /** Cached value for key, loading at most once concurrently. `cacheIf` skips caching (e.g. undefined, errors). */
  async get(key: string, load: () => Promise<V>, cacheIf: (v: V) => boolean = () => true): Promise<V> {
    const hit = this.map.get(key);
    const age = hit ? Date.now() - hit.at : Infinity;
    if (hit && age < this.ttlMs) {
      this.map.delete(key); // LRU: move to the end
      this.map.set(key, hit);
      return hit.value;
    }
    if (hit && age < this.ttlMs + this.staleMs) {
      void this.refresh(key, load, cacheIf).catch(() => {});
      return hit.value;
    }
    return this.refresh(key, load, cacheIf);
  }
}

/** Wraps a single-string-argument public loader with a shared TtlCache. */
export function memoPublic<V>(fn: (key: string) => Promise<V>, ttlMs: number, max = 500) {
  const c = new TtlCache<V>(ttlMs, max);
  return (key: string) => c.get(key, () => fn(key));
}
