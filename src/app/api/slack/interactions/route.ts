// POST /api/slack/interactions: Block Kit buttons (Confirm / Cancel prompts and alert buttons). Same signature
// check and identity rules as /api/slack/commands. Always answers 200 at once; results go to response_url.
import { NextResponse } from "next/server";
import { respond } from "@/lib/slack";
import { readConfirmToken, verify } from "@/lib/slack-security";
import { acknowledge, dispatch, prepare } from "@/lib/slack-service";
import { readBoundedBody } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Payload = {
  type?: string;
  actions?: { action_id?: string; value?: string }[];
  user?: { id?: string; team_id?: string; username?: string };
  team?: { id?: string };
  response_url?: string;
  message?: { text?: string };
};

export async function POST(req: Request) {
  const raw = new TextDecoder().decode(await readBoundedBody(req, 65536));
  if (!verify(raw, req.headers.get("x-slack-request-timestamp"), req.headers.get("x-slack-signature")))
    return NextResponse.json({ error: "Invalid Slack signature" }, { status: 401 });
  let p: Payload;
  try {
    p = JSON.parse(new URLSearchParams(raw).get("payload") ?? "{}") as Payload;
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }
  if (p.type !== "block_actions" || !p.actions?.length) return new NextResponse(null, { status: 200 });
  const actionId = String(p.actions[0]!.action_id ?? "");
  const value = String(p.actions[0]!.value ?? "");
  const slackUser = String(p.user?.id ?? "");
  const team = String(p.team?.id || p.user?.team_id || "");
  const responseUrl = String(p.response_url ?? "");
  try {
    if (actionId === "mdp_cancel") {
      await respond(responseUrl, { replace_original: true, text: "Cancelled." });
    } else if (actionId === "mdp_confirm") {
      const text = readConfirmToken(value, slackUser);
      if (!text) await respond(responseUrl, { replace_original: true, text: ":x: This confirmation expired or is not yours. Run the command again." });
      else {
        await respond(responseUrl, { replace_original: true, text: `:hourglass_flowing_sand: Running \`/mdp ${text.slice(0, 80)}\`…` });
        dispatch({ slackUserId: slackUser, teamId: team, text, responseUrl, replaceOriginal: true });
      }
    } else if (actionId === "mdp_alert" || actionId.startsWith("mdp_alert:")) {
      if (value === "ack") await acknowledge(slackUser, team, responseUrl, p.message?.text);
      else if (value.startsWith("cmd:")) {
        const text = value.slice(4);
        const answer = await prepare(slackUser, team, p.user?.username ?? null, text);
        if (answer) await respond(responseUrl, { ...answer, replace_original: false });
        else dispatch({ slackUserId: slackUser, teamId: team, text, responseUrl, inChannel: true });
      }
    }
  } catch (e) {
    console.error("Slack interaction error", { error: e instanceof Error ? e.message.slice(0, 300) : "UnknownError" });
  }
  return new NextResponse(null, { status: 200 });
}
