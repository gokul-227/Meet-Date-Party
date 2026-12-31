// Owner notifications in Slack, mirroring Remote AI Platform's app/services/slack.py:
// bot token + chat.postMessage, logical channels mapped to channel ids from env vars.
//
//   notify("moderation.report", "New report", { report: r.id, category: "spam", queue: link })
//
// Every message names an event from slack-events.ts, which picks its channel, severity and threshold; staff can
// switch events off. Nothing here ever throws or delays the caller: notify() is fire-and-forget, a missing token
// or channel is a no-op, a duplicate inside the dedup window or the per-channel rate limit drops the message, and
// network errors, 5xx and short 429s are retried twice with backoff. SLACK_OPS_ENABLED=false (kill switch) and
// SLACK_DRY_RUN=true stop every post, slash-command reply and shell alert. Every outcome is logged and kept in
// deliveries(). Rate limit and dedup are per process (in memory), as in RAP.
// Members are never named: ids, counts and categories only. Moderation notices carry the report or item id, its
// category and the queue link, never message text, names, photos or locations.
import { EVENTS, isEnabled, refreshPolicies, severity, type EventName } from "@/lib/slack-events";

export const CHANNELS = {
  critical: "SLACK_CHANNEL_ALERTS_CRITICAL", // health, 5xx bursts
  errors: "SLACK_CHANNEL_ALERTS_ERRORS", // server errors (5xx)
  deploys: "SLACK_CHANNEL_DEPLOYS", // ops/deploy/deploy.sh via ops/slack-notify.sh
  signups: "SLACK_CHANNEL_SIGNUPS", // new accounts, email-verification failures
  payments: "SLACK_CHANNEL_PAYMENTS", // payment webhook outcomes
  moderation: "SLACK_CHANNEL_MODERATION", // reports, blocks, creator verification, review queue
  kpis: "SLACK_CHANNEL_KPIS", // daily KPI digest 07:05 UTC
  imports: "SLACK_CHANNEL_JOB_IMPORTS", // data-import failures (with buttons), daily import digest 07:00 UTC
  security: "SLACK_CHANNEL_SECURITY", // role changes, session revocations, refused /mdp users
  seo: "SLACK_CHANNEL_SEO", // weekly SEO report (Mondays)
  costs: "SLACK_CHANNEL_COSTS", // free-tier usage at 70 % / 90 %
  support: "SLACK_CHANNEL_SUPPORT", // new support requests (id and queue link)
} as const;
export type Channel = keyof typeof CHANNELS;

// As in RAP: a channel whose own id is empty posts to its fallback, then to SLACK_CHANNEL_DEFAULT
// (one #meet-date-party channel is enough to receive everything).
const FALLBACK: Partial<Record<Channel, Channel>> = {
  payments: "signups",
  kpis: "signups",
  critical: "errors",
  imports: "errors",
  security: "critical",
  costs: "critical",
  seo: "kpis",
};

const POST_URL = "https://slack.com/api/chat.postMessage";
const seen = new Map<string, number>();
const sent = new Map<Channel, number[]>();
const pending = new Set<Promise<boolean>>();

const num = (name: string, def: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : def;
};

const truthy = (v: string | undefined, def: boolean) => (v === undefined || v === "" ? def : /^(1|true|yes|on)$/i.test(v.trim()));

/** Kill switch (SLACK_OPS_ENABLED=false) or dry run (SLACK_DRY_RUN=true): nothing is sent to Slack. */
export function suppressed() {
  return !truthy(process.env.SLACK_OPS_ENABLED, true) || truthy(process.env.SLACK_DRY_RUN, false);
}

export function enabled() {
  return Boolean(process.env.SLACK_BOT_TOKEN);
}

export type Delivery = { event: string; channel: string; status: "sent" | "rejected" | "failed" | "off" | "suppressed" | "dry_run" | "deduplicated" | "rate_limited" | "unconfigured"; attempts: number; at: number; error?: string };
const log: Delivery[] = [];
/** The last 200 delivery outcomes in this process, newest last (tests, troubleshooting). */
export function deliveries(): readonly Delivery[] {
  return log;
}
function record(d: Omit<Delivery, "at">) {
  log.push({ ...d, at: Date.now() });
  if (log.length > 200) log.splice(0, log.length - 200);
  const line = JSON.stringify({ level: d.status === "sent" ? "info" : "warn", msg: "slack delivery", ...d });
  if (d.status === "sent") console.info(line);
  else console.warn(line);
}

export function channelId(channel: Channel): string {
  const own = process.env[CHANNELS[channel]] ?? "";
  if (own) return own;
  const fb = FALLBACK[channel];
  if (fb) return channelId(fb);
  return process.env.SLACK_CHANNEL_DEFAULT ?? "";
}

export function emailDomain(email: string | null | undefined) {
  const at = (email ?? "").lastIndexOf("@");
  return at >= 0 ? email!.slice(at + 1).toLowerCase() : "unknown";
}

/** Forget dedup/rate state (tests). */
export function reset() {
  seen.clear();
  sent.clear();
  log.length = 0;
}

/** Wait for in-flight posts (tests, scripts that exit). */
export async function flush() {
  await Promise.allSettled([...pending]);
}

function admit(channel: Channel, dedupKey?: string): "ok" | "deduplicated" | "rate_limited" {
  const now = Date.now();
  if (dedupKey) {
    const key = `${channel}:${dedupKey}`;
    const exp = seen.get(key);
    if (exp !== undefined && exp > now) return "deduplicated";
    if (seen.size > 5000) for (const [k, v] of seen) if (v <= now) seen.delete(k);
    seen.set(key, now + num("SLACK_DEDUP_SECONDS", 900) * 1000);
  }
  const window = (sent.get(channel) ?? []).filter((t) => t > now - 60_000);
  if (window.length >= num("SLACK_MAX_PER_MINUTE", 20)) {
    sent.set(channel, window);
    return "rate_limited";
  }
  window.push(now);
  sent.set(channel, window);
  return "ok";
}

function prefix(text: string) {
  const env = process.env.APP_ENV ?? process.env.NODE_ENV ?? "development";
  return env === "production" ? text : `[${env}] ${text}`;
}

export type Fields = Record<string, string | number | boolean | null | undefined>;
export type Button = { type: "button"; text: { type: "plain_text"; text: string }; action_id: string; value: string; style?: "primary" | "danger" };
export type PostOptions = { dedupKey?: string; buttons?: Button[]; /** Bypass a switched-off event (policy change notices). */ force?: boolean };

/** A Block Kit button. Alert buttons use action_id "mdp_alert" and value "cmd:<mdp command>" or "ack". */
export function button(label: string, actionId: string, value: string, style?: "primary" | "danger"): Button {
  return { type: "button", text: { type: "plain_text", text: label.slice(0, 75) }, action_id: actionId, value: value.slice(0, 2000), ...(style ? { style } : {}) };
}

/** The standard alert buttons: each runs an /mdp command (as the clicking, linked admin), plus Acknowledge. */
export function alertButtons(commands: [label: string, command: string][]): Button[] {
  return [
    ...commands.map(([label, cmd], i) => button(label, `mdp_alert:${i}`, `cmd:${cmd}`, i === 0 ? "primary" : undefined)),
    button("Acknowledge", "mdp_alert:ack", "ack"),
  ];
}

/** Answer through a slash command's / interaction's response_url (valid 30 min, 5 uses). Never rejects. */
export async function respond(responseUrl: string, payload: Record<string, unknown>): Promise<boolean> {
  if (!/^https:\/\/hooks\.slack\.com\//.test(responseUrl)) return false;
  if (suppressed()) return false;
  try {
    const res = await fetch(responseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(num("SLACK_TIMEOUT_SECONDS", 5) * 1000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Slack mrkdwn control characters in values we did not write. */
export const escape = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const ICON = { critical: ":red_circle:", error: ":large_orange_circle:", warning: ":warning:", info: ":large_blue_circle:" } as const;

/** The chat.postMessage body for one alert: plain-text fallback plus Block Kit (body, severity/event context, buttons). */
export function message(event: EventName, target: string, text: string, fields?: Fields, buttons?: Button[]) {
  let body = prefix(text).slice(0, 3000);
  if (fields) {
    const lines = Object.entries(fields)
      .filter(([, v]) => v !== null && v !== undefined && v !== "")
      .map(([k, v]) => `• *${escape(k)}*: ${escape(String(v).slice(0, 300))}`);
    if (lines.length) body += "\n" + lines.join("\n");
  }
  const sev = severity(event);
  return {
    channel: target,
    text: body.slice(0, 3900),
    unfurl_links: false,
    unfurl_media: false,
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: body.slice(0, 2900) } },
      { type: "context", elements: [{ type: "mrkdwn", text: `${ICON[sev]} *MDP · ${sev}* · \`${event}\`` }] },
      ...(buttons?.length ? [{ type: "actions", elements: buttons.slice(0, 5) }] : []),
    ],
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Post one message. Resolves true when Slack accepted it. Never rejects. */
export async function post(event: EventName, text: string, fields?: Fields, opts: PostOptions = {}): Promise<boolean> {
  const channel: Channel = EVENTS[event].channel;
  const out = (status: Delivery["status"], attempts = 0, error?: string) => {
    record({ event, channel, status, attempts, ...(error ? { error } : {}) });
    return status === "sent";
  };
  try {
    await refreshPolicies();
    if (!opts.force && !isEnabled(event)) return out("off");
    if (!truthy(process.env.SLACK_OPS_ENABLED, true)) return out("suppressed");
    const target = channelId(channel);
    if (!enabled() || !target) return out("unconfigured");
    const admitted = admit(channel, opts.dedupKey ? `${event}:${opts.dedupKey}` : undefined);
    if (admitted !== "ok") return out(admitted);
    const payload = JSON.stringify(message(event, target, text, fields, opts.buttons));
    if (truthy(process.env.SLACK_DRY_RUN, false)) return out("dry_run");
    const base = num("SLACK_RETRY_BASE_MS", 500);
    let last = "";
    for (let attempt = 1; attempt <= 3; attempt++) {
      let wait = base * 2 ** (attempt - 1);
      try {
        const res = await fetch(POST_URL, {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.SLACK_BOT_TOKEN}`, "Content-Type": "application/json; charset=utf-8" },
          body: payload,
          signal: AbortSignal.timeout(num("SLACK_TIMEOUT_SECONDS", 5) * 1000),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (res.ok && data.ok === true) return out("sent", attempt);
        last = data.error ?? `HTTP ${res.status}`;
        const retryAfter = Number(res.headers.get("retry-after"));
        const transient = res.status >= 500 || (res.status === 429 && (!Number.isFinite(retryAfter) || retryAfter <= 30));
        if (!transient || attempt === 3) return out("rejected", attempt, last);
        if (res.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0) wait = Math.min(retryAfter * 1000, 30_000);
      } catch (e) {
        last = e instanceof Error ? e.name : "UnknownError";
        if (attempt === 3) return out("failed", attempt, last);
      }
      await sleep(Math.min(wait, 30_000));
    }
    return out("failed", 3, last);
  } catch (e) {
    return out("failed", 0, e instanceof Error ? e.name : "UnknownError");
  }
}

/** Fire-and-forget: schedules the post and returns immediately. Never throws. */
export function notify(event: EventName, text: string, fields?: Fields, opts?: PostOptions): void {
  try {
    const p = post(event, text, fields, opts);
    pending.add(p);
    void p.finally(() => pending.delete(p));
  } catch {
    // never into the caller
  }
}

// ---- MDP events (one-line hooks call these) ----

/** Staff console link on the admin host (the public host does not serve /admin). */
export function adminLink(path: string) {
  return `https://${process.env.ADMIN_HOST || "admin.meet-date-party.com"}${path}`;
}

/** #security: role changes, session revocations, refused /mdp users. Member ids and staff usernames only. */
export function notifySecurity(title: string, fields?: Fields, event: "security.change" | "security.slack" = "security.change") {
  notify(event, `:closed_lock_with_key: ${title}`, fields);
}

/** Sign-ups are not announced one by one: an hourly count above the threshold posts once per hour (RAP-SL-01). */
export function notifySignup() {
  const p = (async () => {
    try {
      const { hit } = await import("@/lib/slack-ops");
      const { threshold } = await import("@/lib/slack-events");
      const hour = new Date().toISOString().slice(0, 13);
      const n = await hit(`slack:signups:${hour}`, new Date(Date.now() + 2 * 3600_000));
      if (n !== threshold("growth.signup_spike")) return false;
      return await post("growth.signup_spike", ":chart_with_upwards_trend: Sign-up spike", { "sign-ups this hour": n, threshold: threshold("growth.signup_spike") });
    } catch {
      return false;
    }
  })();
  pending.add(p);
  void p.finally(() => pending.delete(p));
}

export function notifyVerifyFailed(reason: string) {
  // Grouped: at most one post per reason per dedup window.
  notify("growth.verify_failed", ":warning: Email verification failed", { reason }, { dedupKey: `verify:${reason}` });
}

export function notifyPayment(outcome: string, fields?: Fields) {
  const failed = /fail|invalid|reject|dispute/i.test(outcome);
  const icon = failed ? ":x:" : /refund|cancel/i.test(outcome) ? ":leftwards_arrow_with_hook:" : ":moneybag:";
  notify(failed ? "payment.failure" : "payment.event", `${icon} Payment: ${outcome}`, fields, /fail|invalid|reject/i.test(outcome) ? { dedupKey: `pay:${outcome}` } : undefined);
}

/** #moderation, privacy-preserving: the report id, its category and the queue link. Never the reason text, names,
 * photos, locations or the reported member's id. */
export function notifyReport(reportId: string, category: string, flagged = false) {
  notify("moderation.report", ":shield: New report", { report: reportId, category: flagged ? `${category} (matches blocked terms)` : category, queue: adminLink("/admin/queue") });
}

/** A block between members: the category and the queue only (no ids, no names). */
export function notifyBlock() {
  notify("moderation.block", ":shield: Member blocked another member", { category: "block", queue: adminLink("/admin/queue") }, { dedupKey: `block:${new Date().toISOString().slice(0, 13)}` });
}

export function notifyCreatorVerification(creatorId: string) {
  notify("moderation.creator", ":shield: Creator verification requested", { creator: creatorId, category: "creator verification", queue: adminLink("/admin/creators") });
}

/** Admin review-queue notices (events/venues awaiting review, venue claims): the type, the item id and the link.
 * Titles and claim texts (which carry real names) never go out. */
export function notifyAdminQueue(type: string, _text: string, href: string) {
  const id = /[?&][A-Za-z]+=([^&]+)/.exec(href)?.[1];
  notify("moderation.queue", `:shield: Review queue: ${type}`, { category: type, item: id, queue: href.startsWith("/admin") ? adminLink(href) : href });
}

/** #support: a new support request, as its id and the queue link (never the subject, message, name or email). */
export function notifySupportTicket(ticketId: string, event: "support.ticket" | "support.critical" | "growth.inquiry" = "support.ticket") {
  notify(event, event === "growth.inquiry" ? "Enterprise inquiry" : event === "support.critical" ? "Critical support request" : ":envelope_with_arrow: New support request", { ticket: ticketId, queue: adminLink("/admin/support") });
}

/** 5xx: grouped per route and error name, so a crash loop posts once per dedup window; a burst also pages #critical. */
export function notifyServerError(pathname: string, errorName: string) {
  // Ids (cuid/uuid-like segments) are collapsed so one failing endpoint groups into one alert.
  const route = pathname
    .split("/")
    .map((seg) => (/^[a-z0-9_-]{16,}$/i.test(seg) && /\d/.test(seg) ? ":id" : seg))
    .join("/")
    .slice(0, 120);
  notify("errors.server", ":rotating_light: Server error (500)", { route, error: errorName }, { dedupKey: `5xx:${route}:${errorName}` });
  const p = (async () => {
    try {
      const { hit } = await import("@/lib/slack-ops");
      const { threshold } = await import("@/lib/slack-events");
      const slot = Math.floor(Date.now() / 600_000);
      const n = await hit(`slack:5xx:${slot}`, new Date((slot + 2) * 600_000));
      if (n !== threshold("errors.burst")) return false;
      return await post("errors.burst", ":rotating_light: Server errors burst", { "errors in 10 minutes": n, threshold: threshold("errors.burst") });
    } catch {
      return false;
    }
  })();
  pending.add(p);
  void p.finally(() => pending.delete(p));
}
