// Admin console › Platform › Integrations › Slack (/mdp). ADMIN session only.
//   GET  /api/slack/link                      my linked Slack users
//   POST /api/slack/link {action:"code"}      one-time code for `/mdp link <code>` (stored hashed, single use)
//   POST /api/slack/link {action:"unlink",id} remove one of my links
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, checkOrigin, HttpError, requireAdmin } from "@/lib/security";
import { createLinkCode, identitiesOf } from "@/lib/slack-identity";
import { notifySecurity } from "@/lib/slack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (e: unknown) =>
  e instanceof HttpError ? NextResponse.json({ error: e.message }, { status: e.status }) : NextResponse.json({ error: "Request failed." }, { status: 400 });

export async function GET() {
  try {
    const me = await requireAdmin();
    const rows = await identitiesOf(me.id);
    return NextResponse.json({ identities: rows, signingSecret: !!process.env.SLACK_SIGNING_SECRET, bot: !!process.env.SLACK_BOT_TOKEN });
  } catch (e) {
    return fail(e);
  }
}

const schema = z.union([z.object({ action: z.literal("code") }), z.object({ action: z.literal("unlink"), id: z.string().min(1).max(100) })]);

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const me = await requireAdmin();
    const body = schema.parse(await req.json());
    if (body.action === "code") {
      const { code, expiresAt } = await createLinkCode(me.id);
      await audit(me.id, "slack.link_code.create", me.id, "");
      return NextResponse.json({ code, expiresAt, command: `/mdp link ${code}` }, { status: 201 });
    }
    const row = await db.slackIdentity.findUnique({ where: { id: body.id } });
    if (!row || row.userId !== me.id) return NextResponse.json({ error: "Not found." }, { status: 404 });
    await db.slackIdentity.delete({ where: { id: row.id } });
    await audit(me.id, "slack.identity.unlink", row.slackUserId, "admin console");
    notifySecurity("Slack user unlinked", { admin: `@${me.username}`, "slack user": row.slackUserId }, "security.slack");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
