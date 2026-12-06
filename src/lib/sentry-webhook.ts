// Free Sentry -> Slack bridge (POST /api/webhooks/sentry, from a Sentry internal integration). Pure helpers:
// signature check, PII-free message formatting and a bounded 10-minute dedupe. Unit-tested in tests/sentry-webhook.test.ts.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Fields } from "@/lib/slack";
import { scrubString } from "@/lib/sentry-scrub";

/** Sentry-Hook-Signature = hex HMAC-SHA256 of the raw body keyed with the integration's client secret. */
export function verifySentrySignature(raw: string, signature: string | null, secret: string | undefined): boolean {
  if (!secret || !signature) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(raw, "utf8").digest("hex"));
  const got = Buffer.from(signature.trim());
  return got.length === want.length && timingSafeEqual(got, want);
}

export type SentryAlert = { text: string; fields: Fields; key: string };
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown, max = 200) => (typeof v === "string" || typeof v === "number" ? scrubString(String(v)).slice(0, max) : undefined);
// Only https links into Sentry are passed through.
const link = (...vs: unknown[]) => vs.map((v) => (typeof v === "string" && /^https:\/\/[a-z0-9.-]*sentry\.io\//i.test(v) ? v : undefined)).find(Boolean);

const LEVEL: Record<string, string> = { fatal: ":skull:", error: ":red_circle:", warning: ":warning:", info: ":information_source:", debug: ":mag:" };
const emoji = (level: unknown) => LEVEL[String(level ?? "error").toLowerCase()] ?? ":red_circle:";

/**
 * Builds the Slack message for a Sentry webhook, or null for resources/actions we ignore. Uses an allowlist of
 * fields only (title, culprit, level, environment, release, count, link): user, IP, request and contexts are never read.
 */
export function formatSentryAlert(resource: string, payload: unknown): SentryAlert | null {
  const p = obj(payload);
  const action = str(p.action, 40) ?? "";
  const data = obj(p.data);
  if (resource === "event_alert") {
    const e = obj(data.event);
    const issueId = str(e.issue_id, 40) ?? str(e.event_id, 40) ?? "event";
    return {
      text: `${emoji(e.level)} Sentry alert: ${str(e.title) ?? "Error"}`,
      fields: {
        rule: str(obj(data.triggered_rule).name ?? data.triggered_rule, 100),
        culprit: str(e.culprit),
        environment: str(e.environment, 40),
        release: str(e.release, 40),
        issue: link(e.web_url, e.issue_url),
      },
      key: `issue:${issueId}`,
    };
  }
  if (resource === "issue") {
    if (action !== "created" && action !== "resolved") return null;
    const i = obj(data.issue);
    const resolved = action === "resolved";
    return {
      text: `${resolved ? ":white_check_mark:" : emoji(i.level)} Sentry issue ${action}: ${str(i.title) ?? "Issue"}`,
      fields: {
        culprit: str(i.culprit),
        project: str(obj(i.project).slug, 60),
        events: str(i.count, 20),
        issue: link(i.web_url, i.permalink),
      },
      key: `issue:${str(i.id, 40) ?? "unknown"}:${action}`,
    };
  }
  if (resource === "metric_alert") {
    const rule = obj(obj(data.metric_alert).alert_rule);
    const icon = action === "resolved" ? ":white_check_mark:" : action === "warning" ? ":warning:" : ":red_circle:";
    return {
      text: `${icon} Sentry metric alert ${action}: ${str(data.description_title) ?? str(rule.name) ?? "Metric alert"}`,
      fields: { detail: str(data.description_text, 300), environment: str(rule.environment, 40), link: link(data.web_url) },
      key: `metric:${str(rule.id, 40) ?? str(rule.name, 80) ?? "unknown"}:${action}`,
    };
  }
  if (resource === "installation") {
    return {
      text: `:electric_plug: Sentry integration installation ${action || "event"}`,
      fields: { org: str(obj(obj(data.installation).organization).slug, 60) },
      key: `installation:${action}`,
    };
  }
  return null;
}

/** Bounded in-memory dedupe: the same key posts at most once per window (default 10 minutes). */
export function createDeduper(windowMs = 10 * 60_000, max = 1000) {
  const seen = new Map<string, number>();
  return (key: string, now = Date.now()): boolean => {
    const until = seen.get(key);
    if (until !== undefined && until > now) return false;
    seen.delete(key);
    if (seen.size >= max) {
      for (const [k, v] of seen) if (v <= now) seen.delete(k);
      while (seen.size >= max) seen.delete(seen.keys().next().value as string);
    }
    seen.set(key, now + windowMs);
    return true;
  };
}
