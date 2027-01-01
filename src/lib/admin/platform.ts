// Platform: feature flags, announcements (site banner), incidents, integrations status, usage and SEO.
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { notify, notifySecurity } from "@/lib/slack";
import { indexNowKey } from "@/lib/indexnow";
import { enabledProviders as builtinProviders } from "@/lib/oauth";
import { authProvider, workosProviders } from "@/lib/workos";
import { seoReport, usage, pct } from "@/lib/slack-ops";
import { type Actor, audited, paged, paging, stripeConfigured, writeAudit } from "./core";

// ── feature flags ──
export const flagKey = z.string().trim().min(2).max(80).regex(/^[a-z][a-z0-9._-]+$/, "Use lowercase letters, digits, dots, dashes.");

export async function isEnabled(key: string, fallback = false) {
  try {
    const f = await db.featureFlag.findUnique({ where: { key } });
    return f ? f.enabled : fallback;
  } catch {
    return fallback;
  }
}

export const listFlags = () => db.featureFlag.findMany({ orderBy: { key: "asc" } });

export async function upsertFlag(actor: Actor, input: { key: string; enabled: boolean; description?: string }, via = "console") {
  const prev = await db.featureFlag.findUnique({ where: { key: input.key } });
  const row = await audited(actor, prev ? "admin.flag.set" : "admin.flag.create", input.key, via, (tx) => tx.featureFlag.upsert({
    where: { key: input.key },
    create: { key: input.key, enabled: input.enabled, description: input.description ?? "", updatedBy: actor.id },
    update: { enabled: input.enabled, ...(input.description !== undefined ? { description: input.description } : {}), updatedBy: actor.id },
  }), `${prev?.enabled ?? "new"} → ${input.enabled}`);
  notifySecurity("Feature flag changed", { flag: input.key, value: input.enabled, by: `@${actor.username}`, via });
  return row;
}

export async function deleteFlag(actor: Actor, key: string, via = "console") {
  await audited(actor, "admin.flag.delete", key, via, async (tx) => {
    const { count } = await tx.featureFlag.deleteMany({ where: { key } });
    if (!count) throw new HttpError(404, "Flag not found."); // rolls back the audit row too
  });
  return { ok: true };
}

// ── announcements: the site-wide banner (/api/banner, components/site-banner.tsx) ──
export const BANNER_KEY = "site.maintenanceBanner";

export async function announcements() {
  const [cur, history] = await Promise.all([
    db.platformSetting.findUnique({ where: { key: BANNER_KEY } }),
    db.auditLog.findMany({ where: { targetId: BANNER_KEY }, orderBy: { createdAt: "desc" }, take: 30, include: { actor: { select: { username: true } } } }),
  ]);
  const text = typeof cur?.value === "string" ? cur.value : "";
  return { current: text ? { text, since: cur!.updatedAt } : null, history };
}

export async function createAnnouncement(actor: Actor, text: string, via = "console") {
  const value = text.trim().slice(0, 300);
  if (!value) throw new HttpError(400, "Write the announcement text.");
  await audited(actor, "admin.announcement.create", BANNER_KEY, via, (tx) => tx.platformSetting.upsert({ where: { key: BANNER_KEY }, create: { key: BANNER_KEY, value, updatedBy: actor.id }, update: { value, updatedBy: actor.id } }), value);
  return { ok: true };
}

export async function endAnnouncement(actor: Actor, via = "console") {
  await audited(actor, "admin.announcement.end", BANNER_KEY, via, (tx) => tx.platformSetting.deleteMany({ where: { key: BANNER_KEY } }), "cleared");
  return { ok: true };
}

// ── incidents ──
export const INCIDENT_STATUS = ["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED"] as const;
export const SEVERITY = ["SEV1", "SEV2", "SEV3"] as const;
export const incidentInput = z.object({ title: z.string().trim().min(3).max(200), severity: z.enum(SEVERITY), summary: z.string().trim().max(2000).default("") });
export const incidentUpdate = z.object({ status: z.enum(INCIDENT_STATUS), text: z.string().trim().min(2).max(2000) });
type Upd = { at: string; by: string; status: string; text: string };

export async function listIncidents(f: { status?: string; page?: number; take?: number }) {
  const p = paging(f);
  const where: Prisma.IncidentWhereInput = f.status === "open" ? { status: { not: "RESOLVED" } } : f.status ? { status: f.status } : {};
  const [rows, total] = await Promise.all([db.incident.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip }), db.incident.count({ where })]);
  return paged(rows, total, p);
}

export async function openIncident(actor: Actor, input: z.infer<typeof incidentInput>, via = "console") {
  const first: Upd = { at: new Date().toISOString(), by: actor.username, status: "INVESTIGATING", text: input.summary || "Incident opened." };
  const row = await db.$transaction(async (tx) => {
    const r = await tx.incident.create({ data: { ...input, createdById: actor.id, updates: [first] } });
    await writeAudit(actor, "admin.incident.open", r.id, `${input.severity} ${input.title}`, via, tx);
    return r;
  });
  notify("incident.opened", `:rotating_light: Incident opened (${input.severity})`, { incident: row.id, title: input.title, by: `@${actor.username}` });
  return row;
}

export async function updateIncident(actor: Actor, id: string, input: z.infer<typeof incidentUpdate>, via = "console") {
  const inc = await db.incident.findUnique({ where: { id } });
  if (!inc) throw new HttpError(404, "Incident not found.");
  const updates = [...((inc.updates as Upd[]) ?? []), { at: new Date().toISOString(), by: actor.username, status: input.status, text: input.text }];
  const row = await audited(actor, input.status === "RESOLVED" ? "admin.incident.resolve" : "admin.incident.update", id, via, (tx) => tx.incident.update({ where: { id }, data: { status: input.status, updates, resolvedAt: input.status === "RESOLVED" ? new Date() : null } }), `${input.status}: ${input.text}`);
  return row;
}

// ── integrations (statuses only; secrets never leave the server) ──
const set = (...names: string[]) => names.some((n) => !!process.env[n]);
export async function integrations() {
  const lastRun = await db.jobRun.findFirst({ where: { kind: "refresh", finishedAt: { not: null } }, orderBy: { startedAt: "desc" }, select: { details: true, finishedAt: true } });
  const idx = (lastRun?.details as { indexNow?: { submitted?: number; skipped?: string } } | null)?.indexNow;
  const auth = authProvider();
  const providers = auth === "workos" ? workosProviders() : builtinProviders();
  return [
    { key: "slack", name: "Slack", ok: set("SLACK_BOT_TOKEN"), detail: `bot token ${set("SLACK_BOT_TOKEN") ? "set" : "missing"}, signing secret ${set("SLACK_SIGNING_SECRET") ? "set" : "missing"}` },
    { key: "stripe", name: "Stripe", ok: stripeConfigured(), detail: `${stripeConfigured() ? "secret key set" : "secret key missing"}, webhook secret ${set("STRIPE_WEBHOOK_SECRET") ? "set" : "missing"}` },
    { key: "email", name: `Email (${process.env.MAIL_MODE ?? "file"})`, ok: process.env.MAIL_MODE === "brevo" ? set("BREVO_API_KEY") : set("RESEND_API_KEY", "SMTP_URL"), detail: `${process.env.MAIL_MODE === "brevo" ? `Brevo${set("RESEND_API_KEY") ? ", Resend fallback" : ""}` : process.env.MAIL_MODE ?? "not configured"}; sending from ${process.env.MAIL_FROM ?? "default sender"}` },
    { key: "oauth", name: auth === "workos" ? "Sign-in (WorkOS AuthKit)" : "Sign-in (built-in)", ok: auth === "builtin" || set("WORKOS_API_KEY"), detail: `${auth === "workos" ? "Magic Auth email codes" : "MDP email codes"}${providers.length ? ", " + providers.map((p) => p.label).join(", ") : ""}` },
    { key: "sentry", name: "Sentry", ok: set("SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN"), detail: set("SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN") ? "DSN set" : "DSN missing" },
    { key: "indexnow", name: "IndexNow", ok: !!indexNowKey(), detail: idx ? (idx.skipped ?? `${idx.submitted ?? 0} URLs on ${lastRun?.finishedAt?.toISOString().slice(0, 16).replace("T", " ")}`) : "no submissions recorded" },
    { key: "serpapi", name: "SerpApi", ok: set("SERPAPI_KEY", "SERPAPI_API_KEY") || (await db.dataSource.count({ where: { connector: "serpapi-google-events", apiKeyCiphertext: { not: null } } })) > 0, detail: "Google Events searches (Data › SerpApi usage)" },
  ];
}

export async function usageReport() {
  const items = await usage();
  const month = new Date().toISOString().slice(0, 7);
  // Every sign-in code is one email; it is the bulk of Resend traffic.
  const sent = await db.loginCode.count({ where: { createdAt: { gte: new Date(`${month}-01T00:00:00Z`) } } }).catch(() => 0);
  const resend = { name: "Sign-in code e-mails this month", used: sent, limit: Number(process.env.RESEND_MONTHLY_LIMIT) || 3000, unit: "emails" };
  return [...items, resend].map((u) => ({ ...u, pct: pct(u) }));
}

export async function seo() {
  return { report: await seoReport(), gsc: "https://search.google.com/search-console?resource_id=sc-domain:meet-date-party.com" };
}
