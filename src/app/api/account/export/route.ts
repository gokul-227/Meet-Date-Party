// GET /api/account/export: the signed-in user's data as a downloadable JSON file (GDPR Art. 15/20).
import { NextResponse } from "next/server";
import { rateLimit, requireUser } from "@/lib/security";
import { exportUser } from "@/lib/account/deletion";
import { handle } from "@/lib/account/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(req, "account/export", async () => {
    const user = await requireUser();
    await rateLimit("account-export:" + user.id, 10, 3600);
    const data = await exportUser(user.id);
    const name = `meet-date-party-export-${user.username}-${new Date().toISOString().slice(0, 10)}.json`;
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
      },
    });
  });
}
