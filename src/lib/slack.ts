// Owner notifications in Slack, mirroring Remote AI Platform's app/services/slack.py:
// bot token + chat.postMessage, logical channels mapped to channel ids from env vars.
//
//   notify("signups", "New account", { username: "ana", domain: "gmail.com" })
//
// Nothing here ever throws or delays the caller: notify() is fire-and-forget, a missing token or
// channel is a no-op, and a Slack outage, timeout, rate limit or duplicate inside the dedup window
// just drops the message. Rate limit and dedup are per process (in memory), as in RAP.
// Never pass PII beyond a username and an email domain.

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

export function enabled() {
  return Boolean(process.env.SLACK_BOT_TOKEN);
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
}

/** Wait for in-flight posts (tests, scripts that exit). */
export async function flush() {
  await Promise.allSettled([...pending]);
}

function admit(channel: Channel, dedupKey?: string) {
  const now = Date.now();
  if (dedupKey) {
    const key = `${channel}:${dedupKey}`;
    const exp = seen.get(key);
    if (exp !== undefined && exp > now) return false;
    if (seen.size > 5000) for (const [k, v] of seen) if (v <= now) seen.delete(k);
    seen.set(key, now + num("SLACK_DEDUP_SECONDS", 900) * 1000);
  }
  const window = (sent.get(channel) ?? []).filter((t) => t > now - 60_000);
  if (window.length >= num("SLACK_MAX_PER_MINUTE", 20)) {
    sent.set(channel, window);
    return false;
  }
  window.push(now);
  sent.set(channel, window);
  return true;
}

function prefix(text: string) {
  const env = process.env.APP_ENV ?? process.env.NODE_ENV ?? "development";
  return env === "production" ? text : `[${env}] ${text}`;
}

export type Fields = Record<string, string | number | boolean | null | undefined>;
export type Button = { type: "button"; text: { type: "plain_text"; text: string }; action_id: string; value: string; style?: "primary" | "danger" };
export type PostOptions = { dedupKey?: string; buttons?: Button[] };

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

/** Post one message. Resolves true when Slack accepted it. Never rejects. */
export async function post(channel: Channel, text: string, fields?: Fields, opts: PostOptions = {}): Promise<boolean> {
  try {
    const target = channelId(channel);
    if (!enabled() || !target) return false;
    if (!admit(channel, opts.dedupKey)) return false;
    let body = prefix(text).slice(0, 3000);
    if (fields) {
      const lines = Object.entries(fields)
        .filter(([, v]) => v !== null && v !== undefined && v !== "")
        .map(([k, v]) => `• *${k}*: ${String(v).slice(0, 300)}`);
      if (lines.length) body += "\n" + lines.join("\n");
    }
    const res = await fetch(POST_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.SLACK_BOT_TOKEN}`,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        channel: target,
        text: body.slice(0, 3900),
        unfurl_links: false,
        unfurl_media: false,
        ...(opts.buttons?.length
          ? { blocks: [{ type: "section", text: { type: "mrkdwn", text: body.slice(0, 2900) } }, { type: "actions", elements: opts.buttons.slice(0, 5) }] }
          : {}),
      }),
      signal: AbortSignal.timeout(num("SLACK_TIMEOUT_SECONDS", 5) * 1000),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    const ok = res.ok && data.ok === true;
    if (!ok) console.warn("Slack post rejected", { channel, status: res.status, error: data.error });
    return ok;
  } catch (e) {
    console.warn("Slack post failed", { channel, error: e instanceof Error ? e.name : "UnknownError" });
    return false;
  }
}

/** Fire-and-forget: schedules the post and returns immediately. Never throws. */
export function notify(channel: Channel, text: string, fields?: Fields, opts?: PostOptions): void {
  try {
    if (!enabled() || !channelId(channel)) return;
    const p = post(channel, text, fields, opts);
    pending.add(p);
    void p.finally(() => pending.delete(p));
  } catch {
    // never into the caller
  }
}

// ---- MDP events (one-line hooks call these) ----

/** #security: role changes, session revocations, refused /mdp users. Ids and usernames only. */
export function notifySecurity(title: string, fields?: Fields) {
  notify("security", `:closed_lock_with_key: ${title}`, fields);
}

export function notifySignup(username: string, email: string, method = "password") {
  notify("signups", ":wave: New account", { username: `@${username}`, "email domain": emailDomain(email), method });
}

export function notifyVerifyFailed(reason: string) {
  // Grouped: at most one post per reason per dedup window.
  notify("signups", ":warning: Email verification failed", { reason }, { dedupKey: `verify:${reason}` });
}

export function notifyPayment(outcome: string, fields?: Fields) {
  const icon = /fail|invalid|reject|dispute/i.test(outcome) ? ":x:" : /refund|cancel/i.test(outcome) ? ":leftwards_arrow_with_hook:" : ":moneybag:";
  notify("payments", `${icon} Payment: ${outcome}`, fields, /fail|invalid|reject/i.test(outcome) ? { dedupKey: `pay:${outcome}` } : undefined);
}

export function notifyModeration(title: string, fields?: Fields) {
  notify("moderation", `:shield: ${title}`, fields);
}

/** Admin review-queue notices (events/venues awaiting review, venue claims). Claim texts carry a real name, so only the type and link go out. */
export function notifyAdminQueue(type: string, text: string, href: string) {
  const base = process.env.APP_URL ?? "";
  notifyModeration(type.endsWith(".claim") ? `Review queue: ${type}` : text.slice(0, 200), { type, link: `${base}${href}` });
}

/** 5xx: grouped per route and error name, so a crash loop posts once per dedup window. */
export function notifyServerError(pathname: string, errorName: string) {
  // Ids (cuid/uuid-like segments) are collapsed so one failing endpoint groups into one alert.
  const route = pathname
    .split("/")
    .map((seg) => (/^[a-z0-9_-]{16,}$/i.test(seg) && /\d/.test(seg) ? ":id" : seg))
    .join("/")
    .slice(0, 120);
  notify("errors", ":rotating_light: Server error (500)", { route, error: errorName }, { dedupKey: `5xx:${route}:${errorName}` });
}
