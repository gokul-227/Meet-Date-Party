import { db } from "@/lib/db";
import { reportTargets } from "./report-targets";

type Group = { type: string; id: string; reports: number; reporters: number; reasons: string[] };

// Count against the indexed report window, independently of queue pagination.
// No second store of report text or scheduled expiry task is required.
export async function repeatCases(source?: string, now = new Date()) {
  const since = new Date(now.getTime() - 86400000);
  const scope = source || "all";
  const groups = await db.$queryRaw<Group[]>`
    WITH recent AS (
      SELECT "targetType" AS type, COALESCE("targetId", "postId") AS id,
             "reporterId", "createdAt", left(reason, 160) AS reason
      FROM "Report"
      WHERE status = 'OPEN' AND "createdAt" > ${since} AND "createdAt" <= ${now}
        AND (${scope} = 'all' OR (${scope} = 'legacy' AND "targetId" IS NULL)
          OR (${scope} = 'social' AND "targetId" IS NOT NULL))
    )
    SELECT type, id, count(*)::int AS reports, count(DISTINCT "reporterId")::int AS reporters,
           (array_agg(reason ORDER BY "createdAt" DESC))[1:3] AS reasons
    FROM recent WHERE id IS NOT NULL
    GROUP BY type, id HAVING count(DISTINCT "reporterId") >= 2
    ORDER BY reporters DESC, max("createdAt") DESC, type, id LIMIT 50`;
  const targets = await reportTargets(groups);
  return groups.map(({ type, id, ...counts }) => ({
    ...counts, type, key: type + ":" + id, label: targets.get(type + ":" + id)?.label ?? "No longer available",
  }));
}
