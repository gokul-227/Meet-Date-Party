// Polite HTTP for connectors: descriptive User-Agent, per-host minimum interval, timeouts, and retry with
// exponential backoff (honouring Retry-After) on 429 and 5xx. Errors never include response bodies.
import { isIP } from "node:net";
import { SourceFetchError } from "./types";

export const USER_AGENT = "MeetDateParty-dev-import/0.1 (+https://github.com/; data aggregation dev import)";

const lastCall = new Map<string, number>();
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new SourceFetchError("Aborted."));
    });
  });

export type FetchOpts = {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
  acceptNotModified?: boolean;
  /** Minimum milliseconds between calls to the same host (e.g. 500 = 2 req/s). */
  minIntervalMs?: number;
  signal?: AbortSignal;
  /** Label used in error messages instead of the URL (URLs may carry API keys). */
  label?: string;
  /** fetchJson only: refuse bodies larger than this (default 32 MB) instead of buffering them (Render free: 512 MB). */
  maxBytes?: number;
};

export const DEFAULT_MAX_BYTES = 32 * 1024 * 1024;

/** Reads a body as text, streaming, and aborts once more than maxBytes arrived (or Content-Length says so). */
export async function readCapped(res: Response, maxBytes: number, label: string): Promise<string> {
  const declared = Number(res.headers.get("content-length") ?? "");
  const tooBig = () => new SourceFetchError(`${label}: response larger than ${Math.round(maxBytes / 1048576)} MB`);
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel().catch(() => {});
    throw tooBig();
  }
  if (!res.body) return res.text();
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let out = "",
    n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > maxBytes) {
      await reader.cancel().catch(() => {});
      throw tooBig();
    }
    out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}

export function retryDelayMs(attempt: number, retryAfter: string | null): number {
  if (retryAfter) {
    const secs = Number(retryAfter);
    if (Number.isFinite(secs)) return Math.min(120_000, Math.max(0, secs * 1000));
    const at = Date.parse(retryAfter);
    if (Number.isFinite(at)) return Math.min(120_000, Math.max(0, at - Date.now()));
  }
  return Math.min(60_000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 250);
}

// Connectors fetch public feeds only: refuse credentials, IP literals and private host names.
function importTarget(raw: string): URL {
  const denied = () => new SourceFetchError("Unapproved import destination.");
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    throw denied();
  }
  const { protocol, hostname, username, password } = target;
  if (
    username ||
    password ||
    !["https:", "http:"].includes(protocol) ||
    !hostname.includes(".") ||
    hostname.endsWith(".") ||
    isIP(hostname) ||
    hostname.startsWith("[") ||
    /(^|\.)(localhost|local|internal|lan|home|corp)$/i.test(hostname)
  )
    throw denied();
  return target;
}

export async function politeFetch(url: string, opts: FetchOpts = {}): Promise<Response> {
  const target = importTarget(url);
  const host = target.host;
  const label = opts.label ?? host;
  const retries = opts.retries ?? 3;
  for (let attempt = 0; ; attempt++) {
    const wait = (lastCall.get(host) ?? 0) + (opts.minIntervalMs ?? 0) - Date.now();
    if (wait > 0) await sleep(wait, opts.signal);
    lastCall.set(host, Date.now());
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 60_000);
    opts.signal?.addEventListener("abort", () => ctrl.abort());
    let res: Response | null = null;
    let transport = "";
    try {
      res = await fetch(target.href, {
        method: opts.method ?? "GET",
        headers: { "User-Agent": USER_AGENT, Accept: "*/*", ...opts.headers },
        body: opts.body,
        signal: ctrl.signal,
      });
    } catch (e) {
      transport = (e as Error).name === "AbortError" ? "timeout" : "network error";
    } finally {
      clearTimeout(timer);
    }
    if (res && (res.ok || (opts.acceptNotModified && res.status === 304))) return res;
    const retryable = !res || res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= retries || opts.signal?.aborted) {
      throw new SourceFetchError(res ? `${label}: HTTP ${res.status}` : `${label}: ${transport}`);
    }
    await sleep(retryDelayMs(attempt, res?.headers.get("retry-after") ?? null), opts.signal);
  }
}

export async function fetchJson<T = unknown>(url: string, opts: FetchOpts = {}): Promise<T> {
  const res = await politeFetch(url, { ...opts, headers: { Accept: "application/json", ...opts.headers } });
  const label = opts.label ?? new URL(url).host;
  const text = await readCapped(res, opts.maxBytes ?? DEFAULT_MAX_BYTES, label);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new SourceFetchError(`${label}: malformed JSON`);
  }
}

export function requireArray(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) throw new SourceFetchError(`Unexpected payload shape (${what} is not a list).`);
  return v;
}
