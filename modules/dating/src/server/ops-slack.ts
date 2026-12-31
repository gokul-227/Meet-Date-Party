// Owner moderation notice for dating reports, to the moderation channel (#mdp-moderation). Same rules as the
// app's src/lib/slack.ts: privacy-preserving (the report id, its category and the queue link only; never the
// reason, names, photos, profile text or locations), SLACK_OPS_ENABLED=false (kill switch) and SLACK_DRY_RUN=true
// stop it, "moderation.report" in slack.eventsOff is honoured by the app console only (this service has no access
// to the app database), network errors, 5xx and short 429s are retried twice, and it never throws.
export const REPORT_EVENT = "moderation.report";

const truthy = (v: string | undefined, def: boolean) =>
  v === undefined || v === "" ? def : /^(1|true|yes|on)$/i.test(v.trim());

export function moderationChannel(env: NodeJS.ProcessEnv = process.env) {
  return env.SLACK_CHANNEL_MODERATION || env.SLACK_CHANNEL_DEFAULT || "";
}

export function reportMessage(channel: string, reportId: string, category: string, env: NodeJS.ProcessEnv = process.env) {
  const queue = `https://${env.ADMIN_HOST || "admin.meet-date-party.com"}/admin/queue`;
  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const text = `:shield: New dating report\n• *report*: ${esc(reportId)}\n• *category*: ${esc(category)}\n• *queue*: ${queue}`;
  return {
    channel,
    text,
    unfurl_links: false,
    unfurl_media: false,
    blocks: [
      { type: "section", text: { type: "mrkdwn", text } },
      { type: "context", elements: [{ type: "mrkdwn", text: `:warning: *MDP · warning* · \`${REPORT_EVENT}\`` }] },
    ],
  };
}

/** Resolves "sent" | a reason it was not sent. Never rejects. */
export async function notifyDatingReport(reportId: string, category: string, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  try {
    if (!truthy(env.SLACK_OPS_ENABLED, true)) return "suppressed";
    const channel = moderationChannel(env);
    if (!env.SLACK_BOT_TOKEN || !channel) return "unconfigured";
    const body = JSON.stringify(reportMessage(channel, reportId, category, env));
    if (truthy(env.SLACK_DRY_RUN, false)) return "dry_run";
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch("https://slack.com/api/chat.postMessage", {
          method: "POST",
          headers: { Authorization: `Bearer ${env.SLACK_BOT_TOKEN}`, "Content-Type": "application/json; charset=utf-8" },
          body,
          signal: AbortSignal.timeout(5000),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (res.ok && data.ok) return "sent";
        const retryAfter = Number(res.headers.get("retry-after"));
        const transient = res.status >= 500 || (res.status === 429 && !(retryAfter > 30));
        if (!transient || attempt === 3) {
          console.warn(JSON.stringify({ msg: "slack delivery", event: REPORT_EVENT, status: "rejected", error: data.error ?? res.status }));
          return "rejected";
        }
      } catch (e) {
        if (attempt === 3) {
          console.warn(JSON.stringify({ msg: "slack delivery", event: REPORT_EVENT, status: "failed", error: e instanceof Error ? e.name : "UnknownError" }));
          return "failed";
        }
      }
      await new Promise((r) => setTimeout(r, Number(env.SLACK_RETRY_BASE_MS) > 0 ? Number(env.SLACK_RETRY_BASE_MS) * attempt : 500 * attempt));
    }
    return "failed";
  } catch {
    return "failed";
  }
}
