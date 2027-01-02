// Unified moderation queue (ADMIN_AUDIT "three report stores"): a READ-ONLY view over
//   1. legacy post reports   — Report rows from POST /api/reports (postId set, no targetId)
//   2. reports-v2            — Report rows from POST /api/reports-v2 (targetType + targetId)
//   3. dating safety reports — `reports` table in the dating database (DATING_DATABASE_URL)
// The stores are unchanged; actions stay where they are (admin-v2 reports for 1+2, dating admin for 3).
import { repeatCases } from "./triage";
import pg from "pg";
import { db } from "@/lib/db";
import { priorityTargets, reportTargets } from "./report-targets";

export type QueueSource = "legacy" | "social" | "dating";
export type QueueRow = {
  key: string;
  source: QueueSource;
  id: string;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  targetType: string;
  targetId: string | null;
  /** What was reported, in words: a title, a name or the start of a post. */
  targetLabel: string;
  /** Enough open reports for priority review (Configuration). */
  priority: boolean;
  reason: string;
  category: string | null;
  reporter: string | null;
  createdAt: string;
  actionHref: string; // console screen where the report is handled
  /** Where the reported thing can be seen, when it still exists and has a page. */
  targetHref?: string | null;
};

let pool: pg.Pool | undefined;
function datingPool() {
  const url = process.env.DATING_DATABASE_URL;
  if (!url) return null;
  return (pool ??= new pg.Pool({ connectionString: url, max: 1 }));
}

const DATING_STATUS: Record<string, QueueRow["status"]> = { open: "OPEN", reviewed: "RESOLVED", resolved: "RESOLVED", dismissed: "DISMISSED" };

/** Open dating reports, whatever the queue is filtered by. */
async function openDatingCount() {
  const p = datingPool();
  if (!p) return 0;
  return p.query("SELECT count(*)::int AS n FROM reports WHERE status = 'open'").then((r) => r.rows[0].n as number, () => 0);
}

export async function datingReports(status: "OPEN" | "ALL", limit: number): Promise<{ rows: QueueRow[]; available: boolean }> {
  const p = datingPool();
  if (!p) return { rows: [], available: false };
  try {
    const r = await p.query(
      `SELECT r.id, r.target_id, r.reason, r.category, r.status, r.created_at, pr.name AS reporter, t.name AS target
         FROM reports r LEFT JOIN profiles pr ON pr.user_id = r.reporter_id LEFT JOIN profiles t ON t.user_id = r.target_id
        WHERE ($1::text = 'ALL' OR r.status = 'open') ORDER BY r.created_at DESC LIMIT $2`,
      [status, limit],
    );
    return {
      available: true,
      rows: r.rows.map((x) => ({
        key: `dating:${x.id}`, source: "dating" as const, id: String(x.id), status: DATING_STATUS[x.status] ?? "OPEN",
        targetType: "DATING_PROFILE", targetId: x.target_id ? String(x.target_id) : null, targetLabel: x.target ?? "Deleted profile", priority: false, reason: String(x.reason ?? "").slice(0, 500),
        category: x.category ?? null, reporter: x.reporter ?? null, createdAt: new Date(x.created_at).toISOString(), actionHref: "/admin/dating#dating-reports",
      })),
    };
  } catch {
    // Missing schema (fresh local DB), column drift or unreachable DB: show the social stores, flag dating as unavailable.
    return { rows: [], available: false };
  }
}

export async function moderationQueue(f: { status?: string; source?: string; take?: number }) {
  const status = f.status === "ALL" ? "ALL" : "OPEN";
  const take = Math.min(200, Math.max(1, f.take ?? 100));
  const wantSocial = !f.source || f.source === "social" || f.source === "legacy";
  const [social, dating, counts, openDating] = await Promise.all([
    wantSocial
      ? db.report.findMany({
          where: {
            ...(status === "OPEN" ? { status: "OPEN" } : {}),
            ...(f.source === "legacy" ? { targetId: null, postId: { not: null } } : f.source === "social" ? { targetId: { not: null } } : {}),
          },
          orderBy: { createdAt: "desc" },
          take,
          select: { id: true, targetType: true, targetId: true, postId: true, reason: true, status: true, createdAt: true, reporter: { select: { username: true } } },
        })
      : Promise.resolve([]),
    !f.source || f.source === "dating" ? datingReports(status, take) : Promise.resolve({ rows: [], available: true }),
    db.report.groupBy({ by: ["targetType"], where: { status: "OPEN" }, _count: true }),
    openDatingCount(),
  ]);
  const priority = await priorityTargets();
  const targets = await reportTargets(social.map((r) => ({ type: r.targetType, id: r.targetId ?? r.postId })));
  const socialRows: QueueRow[] = social.map((r) => {
    const legacy = !r.targetId && !!r.postId;
    return {
      key: `${legacy ? "legacy" : "social"}:${r.id}`, source: legacy ? "legacy" : "social", id: r.id, status: r.status,
      targetType: r.targetType, targetId: r.targetId ?? r.postId, targetLabel: targets.get(`${r.targetType}:${r.targetId ?? r.postId}`)?.label ?? "No longer available", targetHref: targets.get(`${r.targetType}:${r.targetId ?? r.postId}`)?.href ?? null, priority: r.status === "OPEN" && priority.has(`${r.targetType}:${r.targetId ?? r.postId}`), reason: r.reason.slice(0, 500), category: null,
      reporter: r.reporter ? `@${r.reporter.username}` : null, createdAt: r.createdAt.toISOString(), actionHref: "/admin/moderation",
    };
  });
  const rows = [...socialRows, ...dating.rows].sort((a, b) => Number(b.priority) - Number(a.priority) || b.createdAt.localeCompare(a.createdAt)).slice(0, take);
  return {
    rows,
    cases: wantSocial ? await repeatCases(f.source) : [],
    datingAvailable: dating.available,
    openSocialByType: Object.fromEntries(counts.map((c) => [c.targetType, c._count])),
    openDating,
  };
}
