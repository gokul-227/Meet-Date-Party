// Registry of every owner Slack alert. The event decides the logical channel, the severity shown in the message
// header and, for some events, a threshold. Staff switch events off ("slack.eventsOff") and change thresholds
// (slack.* number settings) in the admin console's Configuration screen; each change is validated by
// admin-config.ts and written to the audit log (admin.config.set). Policies are read from PlatformSetting and
// cached for 60 seconds; without a database (unit tests, scripts) the defaults apply.
import type { Channel } from "@/lib/slack";

export type Severity = "critical" | "error" | "warning" | "info";
export type SlackEvent = {
  channel: Channel;
  severity: Severity;
  label: string;
  /** PlatformSetting key of a number threshold, and its default. */
  threshold?: { key: ThresholdKey; default: number };
  /** Payment alerts stay quiet while billing is off (BILLING_ENABLED is not "true"). */
  billing?: boolean;
};

export const THRESHOLD_KEYS = [
  "slack.authFailureBurst",
  "slack.signupSpikePerHour",
  "slack.userMilestoneStep",
  "slack.errorBurst",
  "slack.aiFailureBurst",
  "slack.queueBacklog",
  "slack.costWarnPercent",
  "slack.reportBacklog",
] as const;
export type ThresholdKey = (typeof THRESHOLD_KEYS)[number];

export const EVENTS = {
  "incident.opened": { channel: "critical", severity: "critical", label: "Incident opened in the staff console" },
  "errors.server": { channel: "errors", severity: "error", label: "Server error (500), grouped per route" },
  "errors.burst": { channel: "critical", severity: "critical", label: "Server errors burst", threshold: { key: "slack.errorBurst", default: 25 } },
  "errors.sentry": { channel: "errors", severity: "error", label: "Sentry issue alert" },
  "jobs.refresh_failed": { channel: "errors", severity: "error", label: "Refresh job failed or partial" },
  "queue.backlog": { channel: "critical", severity: "warning", label: "Refresh queue backlog", threshold: { key: "slack.queueBacklog", default: 5 } },
  "imports.failed": { channel: "imports", severity: "error", label: "Data import failing" },
  "imports.digest": { channel: "imports", severity: "info", label: "Daily import digest" },
  "ai.provider_failure": { channel: "errors", severity: "error", label: "AI cover generation failing", threshold: { key: "slack.aiFailureBurst", default: 5 } },
  "cost.threshold": { channel: "costs", severity: "warning", label: "Free-tier usage threshold", threshold: { key: "slack.costWarnPercent", default: 70 } },
  "email.failure": { channel: "errors", severity: "error", label: "Sign-in email delivery failing" },
  "payment.event": { channel: "payments", severity: "info", label: "Payment event", billing: true },
  "payment.failure": { channel: "payments", severity: "error", label: "Payment webhook rejected", billing: true },
  "security.change": { channel: "security", severity: "warning", label: "Role, suspension, session, deletion or flag change" },
  "security.slack": { channel: "security", severity: "warning", label: "Slack account linked, unlinked or refused" },
  "security.auth_failures": { channel: "security", severity: "warning", label: "Repeated failed sign-in codes", threshold: { key: "slack.authFailureBurst", default: 20 } },
  "security.staff_new_device": { channel: "security", severity: "warning", label: "Staff sign-in from a new device" },
  "support.critical": { channel: "support", severity: "critical", label: "Critical support request" },
  "growth.inquiry": { channel: "support", severity: "info", label: "Enterprise inquiry" },
  "support.ticket": { channel: "support", severity: "warning", label: "New support request" },
  "growth.signup_spike": { channel: "signups", severity: "info", label: "Sign-ups in the last hour above the threshold", threshold: { key: "slack.signupSpikePerHour", default: 20 } },
  "growth.verify_failed": { channel: "signups", severity: "warning", label: "Email verification failed (grouped)" },
  "growth.milestone": { channel: "kpis", severity: "info", label: "Member count milestone", threshold: { key: "slack.userMilestoneStep", default: 100 } },
  "digest.daily": { channel: "kpis", severity: "info", label: "Daily business digest" },
  "digest.weekly": { channel: "kpis", severity: "info", label: "Weekly business digest (Mondays)" },
  "digest.seo_weekly": { channel: "seo", severity: "info", label: "Weekly SEO report" },
  "deploy.result": { channel: "deploys", severity: "info", label: "Deployed to production" },
  "moderation.report": { channel: "moderation", severity: "warning", label: "New report (id, category, queue link)" },
  "moderation.backlog": { channel: "moderation", severity: "warning", label: "Open reports above the threshold", threshold: { key: "slack.reportBacklog", default: 25 } },
  "moderation.queue": { channel: "moderation", severity: "info", label: "Item waiting in the review queue" },
  "moderation.creator": { channel: "moderation", severity: "info", label: "Creator verification requested" },
  "moderation.block": { channel: "moderation", severity: "info", label: "Member blocked another member (no names)" },
} as const satisfies Record<string, SlackEvent>;
export type EventName = keyof typeof EVENTS;
export const EVENT_NAMES = Object.keys(EVENTS) as EventName[];

/** Sent by shell scripts and the Cloudflare cron worker, not by this app; listed for the docs and the console. */
export const EXTERNAL_EVENTS = {
  "deploy.workflow": "GitHub Actions deploy result (#deploys)",
  "deploy.vm": "ops/deploy/deploy.sh success, failure and rollback (#deploys)",
  "backup.result": "ops/vm/backup/backup.sh backup and restore test (#alerts-critical on failure)",
  "health.down": "Cloudflare cron worker: site or database down",
};

type Policies = { off: Set<string>; thresholds: Partial<Record<ThresholdKey, number>> };
let policies: Policies = { off: new Set(), thresholds: {} };
let loadedAt = 0;
let loading: Promise<void> | null = null;

export function isEvent(name: string): name is EventName {
  return Object.hasOwn(EVENTS, name);
}

export function billingOn() {
  return process.env.BILLING_ENABLED === "true";
}

export function isEnabled(name: EventName) {
  if (policies.off.has(name)) return false;
  const e: SlackEvent = EVENTS[name];
  return !(e.billing && !billingOn());
}

export function threshold(name: EventName): number {
  const t = (EVENTS[name] as SlackEvent).threshold;
  if (!t) return 0;
  return policies.thresholds[t.key] ?? t.default;
}

export function severity(name: EventName): Severity {
  return EVENTS[name].severity;
}

/** Tests and the config screen: replace the cached policies. */
export function setPolicies(p: { off?: string[]; thresholds?: Partial<Record<ThresholdKey, number>> }) {
  policies = { off: new Set(p.off ?? []), thresholds: { ...(p.thresholds ?? {}) } };
  loadedAt = Date.now();
}

export function resetPolicies() {
  policies = { off: new Set(), thresholds: {} };
  loadedAt = 0;
  loading = null;
}

/** Next send re-reads the policies (called after a Configuration change). */
export function invalidatePolicies() {
  loadedAt = 0;
}

/** Re-reads policies at most once a minute. Never throws; a database error keeps the last known policies. */
export async function refreshPolicies(now = Date.now()) {
  if (!process.env.DATABASE_URL || now - loadedAt < 60_000) return;
  loading ??= (async () => {
    try {
      const { db } = await import("@/lib/db");
      const rows = await db.platformSetting.findMany({ where: { key: { in: ["slack.eventsOff", ...THRESHOLD_KEYS] } } });
      const off = rows.find((r) => r.key === "slack.eventsOff")?.value;
      const thresholds: Partial<Record<ThresholdKey, number>> = {};
      for (const r of rows) {
        if ((THRESHOLD_KEYS as readonly string[]).includes(r.key) && typeof r.value === "number" && r.value > 0)
          thresholds[r.key as ThresholdKey] = r.value;
      }
      policies = { off: new Set(Array.isArray(off) ? off.map(String) : []), thresholds };
    } catch (e) {
      console.warn("Slack policies not loaded", { error: e instanceof Error ? e.name : "UnknownError" });
    } finally {
      loadedAt = Date.now();
      loading = null;
    }
  })();
  await loading;
}
