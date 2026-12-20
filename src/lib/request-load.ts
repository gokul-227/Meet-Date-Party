// In-flight HTTP request counter for this Node process, so background work (imports, cleanup) can back off while
// visitors are being served. Render free gives ~0.1 CPU: an import parsing JSON next to a page render doubles TTFB.
//
// installRequestCounter() (called once from instrumentation.ts) wraps http.Server#emit("request") to count requests
// until the response finishes or the socket closes. Background loops call importYield() between items.
import http from "node:http";

type LoadState = { inflight: number; installed: boolean; lastRequestAt: number };
const g = globalThis as unknown as { __mdpLoad?: LoadState };
const state: LoadState = (g.__mdpLoad ??= { inflight: 0, installed: false, lastRequestAt: 0 });

/** Paths that should not make background work pause (keep-warm pings, health checks, the job trigger itself). */
const IGNORED = /^\/(api\/(health|version|jobs\/)|_next\/static\/)/;

export function installRequestCounter() {
  if (state.installed) return;
  state.installed = true;
  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function (this: http.Server, event: string, ...args: unknown[]) {
    if (event === "request") {
      const [req, res] = args as [http.IncomingMessage, http.ServerResponse];
      if (!IGNORED.test(req.url ?? "")) {
        state.inflight++;
        state.lastRequestAt = Date.now();
        let done = false;
        const end = () => {
          if (done) return;
          done = true;
          state.inflight = Math.max(0, state.inflight - 1);
        };
        // Make room for our own listener. Next's proxy to the dating service already uses all 10 that Node allows on
        // one response, so one more logged MaxListenersExceededWarning although nothing leaks.
        res.setMaxListeners(res.getMaxListeners() + 1);
        res.once("finish", end);
        res.once("close", end);
      }
    }
    return emit.apply(this, [event, ...args] as Parameters<typeof emit>);
  } as typeof http.Server.prototype.emit;
}

export const inflightRequests = () => state.inflight;

const immediate = () => new Promise<void>((r) => setImmediate(r));
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Cooperative yield for background loops: always gives the event loop a turn, then waits (up to maxWaitMs) while
 * web requests are in flight, so a page render never competes with an import for the single slow CPU.
 */
export async function importYield(maxWaitMs = 5_000) {
  await immediate();
  const until = Date.now() + maxWaitMs;
  while (state.inflight > 0 && Date.now() < until) await sleep(25);
}
