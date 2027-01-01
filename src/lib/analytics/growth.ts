// Founder Growth figures (admin console → Analytics → Growth), counted from this database only. Staff accounts
// are excluded everywhere. Retention cohorts count only members who turned on "return counts" in Settings,
// because that is the only way a return is recorded (privacy notice). Dating data lives elsewhere and is
// never read here. All days and weeks are UTC.
import { db } from "@/lib/db";

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);

export type Growth = {
  signupsDaily: { day: string; count: number }[];
  signupsWeekly: { week: string; count: number }[];
  activation: { windowDays: number; signups: number; activated: number };
  cohorts: { week: string; size: number; d1: number | null; d7: number | null; d30: number | null }[];
  funnel: { windowDays: number; visits: number; signups: number; activated: number; returning: number };
  features: { feature: string; events: number; people: number }[];
  sources: { source: string; signups: number }[];
  campaigns: { campaign: string; medium: string | null; signups: number }[];
  referrers: { referrer: string; visits: number }[];
  integrations: { integration: string; events: number }[];
  searches: { area: string; searches: number; empty: number }[];
  support: { windowDays: number; requests: number };
  subscriptions: { windowDays: number; started: number; converted: number; cancelled: number };
};

const PEOPLE = `SELECT u."id", u."createdAt" FROM "User" u
  WHERE u."ageConfirmedAt" IS NOT NULL AND u."staffRole" IS NULL AND u."role" <> 'ADMIN'`;
const EV = `SELECT e."name", e."userId", e."props", e."createdAt" FROM "ProductEvent" e
  WHERE e."userId" IS NULL OR e."userId" NOT IN (SELECT "id" FROM "User" WHERE "staffRole" IS NOT NULL OR "role" = 'ADMIN')`;

async function q(sql: string): Promise<Row[]> {
  return db.$queryRawUnsafe<Row[]>(`WITH people AS (${PEOPLE}), ev AS (${EV}) ${sql}`);
}

export async function growth(): Promise<Growth> {
  const [daily, weekly, activation, cohorts, funnel, features, sources, campaigns, referrers, integrations, searches, other] = await Promise.all([
    q(`SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
         (SELECT count(*) FROM people p WHERE (p."createdAt" AT TIME ZONE 'UTC')::date = d.day) AS count
       FROM generate_series((now() AT TIME ZONE 'UTC')::date - 29, (now() AT TIME ZONE 'UTC')::date, interval '1 day') AS d(day)
       ORDER BY d.day`),
    q(`SELECT to_char(w.week, 'YYYY-MM-DD') AS week,
         (SELECT count(*) FROM people p WHERE (p."createdAt" AT TIME ZONE 'UTC') >= w.week
            AND (p."createdAt" AT TIME ZONE 'UTC') < w.week + interval '1 week') AS count
       FROM generate_series(date_trunc('week', now() AT TIME ZONE 'UTC') - interval '11 weeks',
                            date_trunc('week', now() AT TIME ZONE 'UTC'), interval '1 week') AS w(week)
       ORDER BY w.week`),
    q(`SELECT count(*) AS signups, count(*) FILTER (WHERE p."id" IN
         (SELECT "userId" FROM ev WHERE "name" = 'first_value_reached')) AS activated
       FROM people p WHERE p."createdAt" >= now() - interval '90 days'`),
    q(`SELECT to_char(w.week, 'YYYY-MM-DD') AS week, c.size,
         CASE WHEN (now() AT TIME ZONE 'UTC') < w.week + interval '8 days' THEN NULL ELSE c.d1 END AS d1,
         CASE WHEN (now() AT TIME ZONE 'UTC') < w.week + interval '14 days' THEN NULL ELSE c.d7 END AS d7,
         CASE WHEN (now() AT TIME ZONE 'UTC') < w.week + interval '37 days' THEN NULL ELSE c.d30 END AS d30
       FROM generate_series(date_trunc('week', now() AT TIME ZONE 'UTC') - interval '11 weeks',
                            date_trunc('week', now() AT TIME ZONE 'UTC'), interval '1 week') AS w(week)
       CROSS JOIN LATERAL (
         SELECT count(*) AS size,
           count(*) FILTER (WHERE EXISTS (SELECT 1 FROM ev WHERE ev."userId" = p."id" AND ev."name" = 'returning_session'
             AND ev."createdAt" >= p."createdAt" + interval '1 day')) AS d1,
           count(*) FILTER (WHERE EXISTS (SELECT 1 FROM ev WHERE ev."userId" = p."id" AND ev."name" = 'returning_session'
             AND ev."createdAt" >= p."createdAt" + interval '7 days')) AS d7,
           count(*) FILTER (WHERE EXISTS (SELECT 1 FROM ev WHERE ev."userId" = p."id" AND ev."name" = 'returning_session'
             AND ev."createdAt" >= p."createdAt" + interval '30 days')) AS d30
         FROM people p JOIN "UserSettings" s ON s."userId" = p."id" AND s."measureReturns"
         WHERE (p."createdAt" AT TIME ZONE 'UTC') >= w.week AND (p."createdAt" AT TIME ZONE 'UTC') < w.week + interval '1 week') c
       ORDER BY w.week DESC`),
    q(`SELECT (SELECT count(*) FROM ev WHERE "name" = 'landing_viewed' AND "createdAt" >= now() - interval '30 days') AS visits,
         count(*) AS signups,
         count(*) FILTER (WHERE p."id" IN (SELECT "userId" FROM ev WHERE "name" = 'first_value_reached')) AS activated,
         count(*) FILTER (WHERE p."id" IN (SELECT "userId" FROM ev WHERE "name" = 'returning_session')) AS returning
       FROM people p WHERE p."createdAt" >= now() - interval '30 days'`),
    q(`SELECT "props"->>'feature' AS feature, count(*) AS events, count(DISTINCT "userId") AS people FROM ev
       WHERE "name" = 'feature_used' AND "props" ? 'feature' AND "createdAt" >= now() - interval '30 days'
       GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 15`),
    q(`SELECT coalesce("props"->>'utm_source', CASE WHEN ("props"->>'referred')::boolean THEN 'referral' END, 'direct') AS source,
         count(*) AS signups FROM ev WHERE "name" = 'signup_completed' AND "createdAt" >= now() - interval '90 days'
       GROUP BY 1 ORDER BY 2 DESC, 1`),
    q(`SELECT "props"->>'utm_campaign' AS campaign, "props"->>'utm_medium' AS medium, count(*) AS signups FROM ev
       WHERE "name" = 'signup_completed' AND "props" ? 'utm_campaign' AND "createdAt" >= now() - interval '90 days'
       GROUP BY 1, 2 ORDER BY 3 DESC, 1 LIMIT 15`),
    q(`SELECT coalesce("props"->>'referrer', 'direct') AS referrer, count(*) AS visits FROM ev
       WHERE "name" = 'landing_viewed' AND "createdAt" >= now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC, 1`),
    q(`SELECT "props"->>'integration' AS integration, count(*) AS events FROM ev
       WHERE "name" = 'integration_used' AND "props" ? 'integration' AND "createdAt" >= now() - interval '90 days'
       GROUP BY 1 ORDER BY 2 DESC, 1`),
    q(`SELECT coalesce("props"->>'area', 'all') AS area, count(*) AS searches,
         count(*) FILTER (WHERE ("props"->>'results')::int = 0) AS empty FROM ev
       WHERE "name" = 'search_performed' AND "createdAt" >= now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC, 1`),
    q(`SELECT count(*) FILTER (WHERE "name" = 'support_requested' AND "createdAt" >= now() - interval '30 days') AS support,
         count(*) FILTER (WHERE "name" = 'subscription_started' AND "createdAt" >= now() - interval '90 days') AS started,
         count(*) FILTER (WHERE "name" = 'subscription_converted' AND "createdAt" >= now() - interval '90 days') AS converted,
         count(*) FILTER (WHERE "name" = 'subscription_cancelled' AND "createdAt" >= now() - interval '90 days') AS cancelled
       FROM ev`),
  ]);
  const nil = (v: unknown) => (v === null || v === undefined ? null : n(v));
  return {
    signupsDaily: daily.map((r) => ({ day: String(r.day), count: n(r.count) })),
    signupsWeekly: weekly.map((r) => ({ week: String(r.week), count: n(r.count) })),
    activation: { windowDays: 90, signups: n(activation[0]?.signups), activated: n(activation[0]?.activated) },
    cohorts: cohorts.map((r) => ({ week: String(r.week), size: n(r.size), d1: nil(r.d1), d7: nil(r.d7), d30: nil(r.d30) })),
    funnel: { windowDays: 30, visits: n(funnel[0]?.visits), signups: n(funnel[0]?.signups), activated: n(funnel[0]?.activated), returning: n(funnel[0]?.returning) },
    features: features.map((r) => ({ feature: String(r.feature), events: n(r.events), people: n(r.people) })),
    sources: sources.map((r) => ({ source: String(r.source), signups: n(r.signups) })),
    campaigns: campaigns.map((r) => ({ campaign: String(r.campaign), medium: r.medium == null ? null : String(r.medium), signups: n(r.signups) })),
    referrers: referrers.map((r) => ({ referrer: String(r.referrer), visits: n(r.visits) })),
    integrations: integrations.map((r) => ({ integration: String(r.integration), events: n(r.events) })),
    searches: searches.map((r) => ({ area: String(r.area), searches: n(r.searches), empty: n(r.empty) })),
    support: { windowDays: 30, requests: n(other[0]?.support) },
    subscriptions: { windowDays: 90, started: n(other[0]?.started), converted: n(other[0]?.converted), cancelled: n(other[0]?.cancelled) },
  };
}
