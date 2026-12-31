import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { adminLink, post } from "@/lib/slack";
import { REPORT_CATEGORIES } from "../../../../../modules/dating/src/server/features";

const report = z.object({ reportId: z.string().uuid(), category: z.enum(REPORT_CATEGORIES) }).strict();

export async function POST(request: Request) {
  const key = process.env.DATING_REPORT_SECRET;
  const expected = Buffer.from(`Bearer ${key}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (!key || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return new Response(null, { status: 401 });

  const parsed = report.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { reportId, category } = parsed.data;
  await post("moderation.report", ":shield: New dating report", {
    report: reportId, category, queue: adminLink("/admin/queue"),
  }, { dedupKey: `dating:${reportId}` });
  return new Response(null, { status: 202 });
}
