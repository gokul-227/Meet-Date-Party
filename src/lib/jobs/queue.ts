// Job queue between the web process and the mdp-worker container (VM deploy, docs/ops/VM.md).
// The web route claims the run slot (startRun) and pushes the run id onto a Redis list; the worker pops it and runs
// executeRun, so imports/cleanup/IndexNow/digests never use the web process's CPU or memory.
// Without REDIS_URL (local dev, tests) or when Redis is unreachable, callers fall back to running in-process.
// A tiny RESP client (LPUSH / BRPOP only) keeps this free of an extra npm dependency.
import net from "node:net";

export const REFRESH_QUEUE = "mdp:jobs:refresh";

export function queueEnabled() {
  return Boolean(process.env.REDIS_URL) && process.env.JOBS_MODE === "queue";
}

export function encodeCommand(args: string[]) {
  return `*${args.length}\r\n` + args.map((a) => `$${Buffer.byteLength(a)}\r\n${a}\r\n`).join("");
}

export type Reply = string | number | null | Reply[];

/** Parses one RESP reply from buf; returns [reply, bytesConsumed] or null when incomplete. */
export function parseReply(buf: Buffer, at = 0): [Reply, number] | null {
  const nl = buf.indexOf("\r\n", at);
  if (nl < 0) return null;
  const type = String.fromCharCode(buf[at]);
  const line = buf.toString("utf8", at + 1, nl);
  const next = nl + 2;
  if (type === "+") return [line, next];
  if (type === "-") throw new Error(`redis: ${line}`);
  if (type === ":") return [Number(line), next];
  if (type === "$") {
    const len = Number(line);
    if (len < 0) return [null, next];
    if (buf.length < next + len + 2) return null;
    return [buf.toString("utf8", next, next + len), next + len + 2];
  }
  if (type === "*") {
    const n = Number(line);
    if (n < 0) return [null, next];
    const out: Reply[] = [];
    let pos = next;
    for (let i = 0; i < n; i++) {
      const r = parseReply(buf, pos);
      if (!r) return null;
      out.push(r[0]);
      pos = r[1];
    }
    return [out, pos];
  }
  throw new Error(`redis: unexpected reply type ${type}`);
}

/** Sends one command on a fresh connection and resolves with its reply. */
export function redisCommand(args: string[], timeoutMs = 5_000): Promise<Reply> {
  const url = new URL(process.env.REDIS_URL || "redis://127.0.0.1:6379");
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host: url.hostname, port: Number(url.port || 6379) });
    let buf = Buffer.alloc(0);
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error("redis: timeout"));
    }, timeoutMs);
    const done = (fn: () => void) => {
      clearTimeout(timer);
      sock.end();
      fn();
    };
    sock.on("connect", () => {
      const pre = url.password ? encodeCommand(["AUTH", decodeURIComponent(url.password)]) : "";
      sock.write(pre + encodeCommand(args));
    });
    let skipAuth = Boolean(url.password);
    sock.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      try {
        for (;;) {
          const r = parseReply(buf);
          if (!r) return;
          buf = buf.subarray(r[1]);
          if (skipAuth) {
            skipAuth = false;
            continue;
          }
          return done(() => resolve(r[0]));
        }
      } catch (e) {
        done(() => reject(e));
      }
    });
    sock.on("error", (e) => done(() => reject(e)));
  });
}

export async function enqueueRefresh(runId: string) {
  await redisCommand(["LPUSH", REFRESH_QUEUE, runId]);
}

/** Blocks up to waitSeconds for the next run id; null on timeout. */
export async function popRefresh(waitSeconds = 30): Promise<string | null> {
  const r = await redisCommand(["BRPOP", REFRESH_QUEUE, String(waitSeconds)], (waitSeconds + 5) * 1000);
  return Array.isArray(r) && typeof r[1] === "string" ? r[1] : null;
}
