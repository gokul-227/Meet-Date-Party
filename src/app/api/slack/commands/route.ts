// POST /api/slack/commands: the /mdp slash command (form-encoded, signed by Slack). See docs/ops/SLACK.md.
// Verifies X-Slack-Signature (SLACK_SIGNING_SECRET, 5-minute window) before reading anything, answers within
// Slack's 3 seconds, and runs real work in the background, posting the answer to response_url.
import { NextResponse } from "next/server";
import { verify } from "@/lib/slack-security";
import { dispatch, ephemeral, prepare } from "@/lib/slack-service";
import { readBoundedBody } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = new TextDecoder().decode(await readBoundedBody(req, 16384));
  if (!verify(raw, req.headers.get("x-slack-request-timestamp"), req.headers.get("x-slack-signature")))
    return NextResponse.json({ error: "Invalid Slack signature" }, { status: 401 });
  const form = new URLSearchParams(raw);
  const slackUser = form.get("user_id") ?? "";
  const team = form.get("team_id") ?? "";
  const text = (form.get("text") ?? "").trim();
  try {
    const answer = await prepare(slackUser, team, form.get("user_name"), text);
    if (answer) return NextResponse.json(answer);
    dispatch({ slackUserId: slackUser, teamId: team, text, responseUrl: form.get("response_url") ?? "" });
    return NextResponse.json(ephemeral(`:hourglass_flowing_sand: Working on \`/mdp ${text.slice(0, 80)}\`…`));
  } catch (e) {
    console.error("Slack command error", { error: e instanceof Error ? e.message.slice(0, 300) : "UnknownError" });
    return NextResponse.json(ephemeral(":x: Something went wrong; it is in the server logs."));
  }
}
