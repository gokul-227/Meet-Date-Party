// POST /api/account/delete {confirmation: "DELETE"}: schedules deletion of the signed-in account (30-day grace
// period), hides it at once and signs out every session. See src/lib/account/deletion.ts.
import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit, requireUser } from "@/lib/security";
import { requestDeletion, GRACE_DAYS } from "@/lib/account/deletion";
import { handle, readJson } from "@/lib/account/http";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ confirmation: z.literal("DELETE", { error: 'Type DELETE to confirm.' }) });

export async function POST(req: Request) {
  return handle(req, "account/delete", async () => {
    const user = await requireUser();
    await rateLimit("account-delete:" + user.id, 5, 3600);
    Body.parse(await readJson(req));
    const { scheduledFor } = await requestDeletion(user.id);
    (await cookies()).delete("fo_session");
    return NextResponse.json({ ok: true, scheduledFor: scheduledFor.toISOString(), graceDays: GRACE_DAYS });
  });
}
