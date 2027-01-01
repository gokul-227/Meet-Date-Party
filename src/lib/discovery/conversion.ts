import { db } from "@/lib/db";
import { optedOut as analyticsOptedOut } from "@/lib/analytics/server";

function monday(date: Date) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d;
}

export async function countHome(userId: string, now = new Date()) {
  const week = monday(now);
  const previous = new Date(week.getTime() - 7 * 86400000);
  // Consent is part of each write predicate so a stale tab cannot undo withdrawal.
  const where = { userId, measureReturns: true };
  await db.userSettings.updateMany({
    where: { ...where, firstHomeWeek: null },
    data: { firstHomeWeek: week },
  });
  await db.userSettings.updateMany({
    where: { ...where, firstHomeWeek: previous, returnedNextWeek: false },
    data: { returnedNextWeek: true },
  });
}

export async function cohorts(since: Date) {
  const rows = await db.$queryRaw<{ week: Date; members: number; returns: number }[]>`
    SELECT "firstHomeWeek" AS week, count(*)::int AS members,
      count(*) FILTER (WHERE "returnedNextWeek")::int AS returns
    FROM "UserSettings" WHERE "measureReturns" AND "firstHomeWeek" >= ${monday(since)}
    GROUP BY 1 ORDER BY 1 DESC`;
  return rows.map(({ week, members, returns }) => ({
    week: week.toISOString().slice(0, 10), members, returns,
    partial: week.getTime() + 14 * 86400000 > Date.now(),
  }));
}

export async function captureConversion(type: string, action: string) {
  const key = process.env.POSTHOG_KEY?.trim();
  // Under Do Not Track / Global Privacy Control (see the API route's analytics scope) nothing is sent.
  if (!key || analyticsOptedOut() || type !== "completed" || !["rsvp", "going", "interested"].includes(action)) return;
  await fetch("https://eu.i.posthog.com/capture/", {
    method: "POST", redirect: "error", credentials: "omit", signal: AbortSignal.timeout(1500),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: key, event: "event_gate_completed",
      properties: { distinct_id: crypto.randomUUID(), $process_person_profile: false, $geoip_disable: true },
    }),
  }).catch(() => undefined);
}
