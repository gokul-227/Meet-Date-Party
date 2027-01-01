// Live dating events (new message, typing, refresh, "session ended") for the browser sockets of one user, across
// every app process (F095). Each process keeps its own sockets and delivers to them; with REDIS_URL set it also
// publishes each event on one Redis channel and delivers the events other processes publish. Authorisation stays on
// the receiving side: before anything is sent, the socket's own session is checked again, so a process never trusts
// a published event to say who may read it. Without Redis, or while it is unreachable, events reach the sockets of
// this process only (the behaviour of a single process). Dependency-free: the RESP helpers of the job queue.
import net from "node:net";
import { randomUUID } from "node:crypto";
import type { FastifyRequest } from "fastify";
import type { WebSocket } from "ws";
import { encodeCommand, parseReply } from "../../../../src/lib/jobs/queue.ts";

export const REALTIME_CHANNEL = "mdp:dating:live";

type LiveEvent = { type: string } & Record<string, unknown>;
type Wire =
  | { from: string; kind: "event"; user: string; event: LiveEvent }
  | { from: string; kind: "close"; user: string; code?: number; reason?: string };

export type RealtimeOptions = {
  /** Redis to fan out through (REDIS_URL). Unset: this process only. */
  redisUrl?: string;
  /** Re-checks the session behind a socket; throws when it no longer may receive events. */
  authorize: (request: FastifyRequest) => Promise<{ id: string }>;
  channel?: string;
  log?: (message: string) => void;
};

const isUuidish = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

export function createRealtime(opts: RealtimeOptions) {
  const self = randomUUID();
  const channel = opts.channel ?? REALTIME_CHANNEL;
  const sockets = new Map<string, Set<WebSocket>>();
  const requests = new WeakMap<WebSocket, FastifyRequest>();
  const url = opts.redisUrl ? new URL(opts.redisUrl) : null;
  let stopped = false;
  let warned = false;

  function deliver(user: string, event: LiveEvent) {
    for (const socket of sockets.get(user) || [])
      void (async () => {
        try {
          const request = requests.get(socket);
          if (!request) throw new Error("Session missing");
          if ((await opts.authorize(request)).id !== user) throw new Error("Session changed");
          if (socket.readyState === 1) socket.send(JSON.stringify(event));
        } catch {
          socket.close(1008, "Session ended");
        }
      })();
  }

  function closeLocal(user: string, code?: number, reason?: string) {
    for (const socket of sockets.get(user) || []) socket.close(code, reason);
    sockets.delete(user);
  }

  function received(payload: unknown) {
    let m: Partial<Wire>;
    try {
      m = JSON.parse(String(payload));
    } catch {
      return;
    }
    if (!m || m.from === self || !isUuidish(m.user)) return;
    if (m.kind === "event" && m.event && typeof m.event.type === "string") deliver(m.user, m.event);
    else if (m.kind === "close")
      closeLocal(m.user, typeof m.code === "number" ? m.code : undefined, typeof m.reason === "string" ? m.reason.slice(0, 120) : undefined);
  }

  /** One long-lived Redis connection, reopened with backoff after any error. */
  function connection(name: string, onOpen: (write: (args: string[]) => void) => void, onReply: (r: unknown) => void) {
    const state = { ready: false, sock: null as net.Socket | null, write: (_args: string[]) => {} };
    let delay = 500;
    let timer: NodeJS.Timeout | null = null;
    const open = () => {
      if (stopped || !url) return;
      const sock = net.connect({ host: url.hostname, port: Number(url.port || 6379) });
      state.sock = sock;
      let buf = Buffer.alloc(0);
      let skipAuth = Boolean(url.password);
      state.write = (args) => void sock.write(encodeCommand(args));
      sock.setNoDelay(true);
      sock.on("connect", () => {
        if (url.password) state.write(["AUTH", decodeURIComponent(url.password)]);
        onOpen(state.write);
        state.ready = true;
        delay = 500;
        if (warned) opts.log?.(`dating live events: Redis ${name} connection restored`);
        warned = false;
      });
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
            onReply(r[0]);
          }
        } catch {
          sock.destroy();
        }
      });
      const down = () => {
        state.ready = false;
        if (state.sock !== sock) return;
        state.sock = null;
        if (stopped) return;
        if (!warned) opts.log?.("dating live events: Redis unavailable, delivering in this process only");
        warned = true;
        timer = setTimeout(open, delay);
        timer.unref();
        delay = Math.min(delay * 2, 30_000);
      };
      sock.on("error", down);
      sock.on("close", down);
    };
    open();
    return {
      state,
      stop() {
        if (timer) clearTimeout(timer);
        state.ready = false;
        state.sock?.destroy();
        state.sock = null;
      },
    };
  }

  let subscribed = false;
  const sub = url
    ? connection(
        "subscriber",
        (write) => {
          subscribed = false;
          write(["SUBSCRIBE", channel]);
        },
        (r) => {
          if (!Array.isArray(r)) return;
          if (r[0] === "subscribe" && r[1] === channel) subscribed = true;
          if (r[0] === "message" && r[1] === channel) received(r[2]);
        },
      )
    : null;
  // Replies to PUBLISH (subscriber counts) are read and dropped.
  const pub = url ? connection("publisher", () => {}, () => {}) : null;

  function publish(m: Wire) {
    if (pub?.state.ready) pub.state.write(["PUBLISH", channel, JSON.stringify(m)]);
  }

  return {
    /** Registers an authenticated socket of `user`; removed again when it closes. */
    add(user: string, socket: WebSocket, request: FastifyRequest) {
      if (!sockets.has(user)) sockets.set(user, new Set());
      sockets.get(user)!.add(socket);
      requests.set(socket, request);
      socket.on("close", () => {
        sockets.get(user)?.delete(socket);
        if (!sockets.get(user)?.size) sockets.delete(user);
      });
    },
    /** Sends an event to every socket of `user`, in this process and (through Redis) in the others. */
    emit(user: string, event: LiveEvent) {
      deliver(user, event);
      publish({ from: self, kind: "event", user, event });
    },
    /** Closes every socket of `user` in every process (sign-out, suspension, deletion). */
    close(user: string, code?: number, reason?: string) {
      closeLocal(user, code, reason);
      publish({ from: self, kind: "close", user, ...(code ? { code } : {}), ...(reason ? { reason } : {}) });
    },
    /** True when events published here reach the other processes and theirs reach this one. */
    shared() {
      return Boolean(pub?.state.ready && sub?.state.ready && subscribed);
    },
    stop() {
      stopped = true;
      sub?.stop();
      pub?.stop();
    },
  };
}

export type Realtime = ReturnType<typeof createRealtime>;
