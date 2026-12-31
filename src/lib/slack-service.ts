// /mdp request handling (mirrors RAP app/domains/slack/service.py).
//
// prepare(): answers inside Slack's 3 seconds (help, link, whoami, unlink, not authorised, usage errors and
//   Confirm / Cancel prompts). Returns null when the command should run.
// dispatch(): runs the command in the background in this Node process and posts the answer to response_url.
// Every run writes a `slack.command` audit row; refused users are reported to #security.
import { audit } from "@/lib/security";
import { notifySecurity, respond, button } from "@/lib/slack";
import { confirmToken } from "@/lib/slack-security";
import * as identity from "@/lib/slack-identity";
import { helpText, parse, UsageError } from "@/lib/slack-commands";

export type SlackAnswer = Record<string, unknown>;

export const ephemeral = (text: string): SlackAnswer => ({ response_type: "ephemeral", text });

const NOT_AUTHORISED =
  ":no_entry: Not authorised. Link your Slack user to an ADMIN account first: admin.meet-date-party.com › Platform › Integrations › *Generate link code*, then `/mdp link <code>`.";

async function refuse(slackUserId: string, teamId: string, text: string) {
  notifySecurity("Refused /mdp user", { "slack user": slackUserId, team: teamId, command: text.split(/\s+/).slice(0, 2).join(" ") }, "security.slack");
  await audit(null, "slack.refused", slackUserId, `team ${teamId}: ${text.slice(0, 120)}`).catch(() => {});
  return ephemeral(NOT_AUTHORISED);
}

export async function prepare(slackUserId: string, teamId: string, username: string | null, text: string): Promise<SlackAnswer | null> {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const head = (words[0] ?? "help").toLowerCase();
  if (head === "help" || head === "") return ephemeral(helpText(words[1]));
  if (head === "link") {
    if (!words[1]) return ephemeral("Usage: `/mdp link ABCD-EFGH` (generate the code in the admin console › Platform › Integrations).");
    const user = await identity.redeem(words[1], slackUserId, teamId, username);
    if (!user) return refuse(slackUserId, teamId, "link (invalid or expired code)");
    await audit(user.id, "slack.identity.link", slackUserId, `team ${teamId}`);
    notifySecurity("Slack user linked to an admin account", { admin: `@${user.username}`, "slack user": slackUserId }, "security.slack");
    return ephemeral(`:link: Linked to *@${user.username}* (ADMIN). Try \`/mdp status\`.`);
  }
  if (head === "unlink") {
    const done = await identity.unlink(slackUserId);
    if (done) await audit(null, "slack.identity.unlink", slackUserId, "via /mdp unlink");
    return ephemeral(done ? "Unlinked. `/mdp` no longer acts as your admin account." : "This Slack user was not linked.");
  }
  const user = await identity.resolve(slackUserId, teamId);
  if (!user) return refuse(slackUserId, teamId, text);
  if (head === "whoami") return ephemeral(`You are *@${user.username}* (${user.role}), linked from Slack user ${slackUserId}.`);
  const { cmd, args } = parse(text);
  if (!cmd) return ephemeral(`Unknown command \`${text.slice(0, 80)}\`.\n${helpText()}`);
  if (args.length < cmd.minArgs) return ephemeral(`Usage: \`/mdp ${cmd.name} ${cmd.usage}\``);
  return confirmPrompt(slackUserId, text);
}

/** The Confirm / Cancel prompt for a confirm-type command, or null when the command runs at once. */
export function confirmPrompt(slackUserId: string, text: string): SlackAnswer | null {
  const { cmd } = parse(text);
  if (!cmd?.confirm) return null;
  return {
    response_type: "ephemeral",
    text: `Confirm: /mdp ${text}`,
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: `:warning: *Confirm* \`/mdp ${text.slice(0, 200)}\`?\n_${cmd.help}._ Only you can confirm; the prompt expires.` } },
      { type: "actions", elements: [button("Confirm", "mdp_confirm", confirmToken(slackUserId, text), "danger"), button("Cancel", "mdp_cancel", "cancel")] },
    ],
  };
}

/** Run the command now (caller already authorised it). Returns the answer text. */
export async function run(slackUserId: string, teamId: string, text: string): Promise<string> {
  const user = await identity.resolve(slackUserId, teamId);
  if (!user) return NOT_AUTHORISED;
  const { cmd, args } = parse(text);
  if (!cmd) return `Unknown command \`${text.slice(0, 80)}\`.`;
  let outcome = "ok";
  try {
    return await cmd.handler({ user, slackUserId }, args);
  } catch (e) {
    outcome = e instanceof UsageError ? "refused" : "error";
    if (e instanceof UsageError) return `:x: ${e.message}`;
    console.error("Slack command failed", { command: cmd.name, error: e instanceof Error ? e.message.slice(0, 300) : "UnknownError" });
    return `:x: \`/mdp ${cmd.name}\` failed. The error is in the server logs.`;
  } finally {
    await audit(user.id, "slack.command", slackUserId, `${cmd.name} ${args.join(" ")}`.slice(0, 300) + ` [${outcome}]`).catch(() => {});
  }
}

const inflight = new Set<Promise<unknown>>();

/** Fire-and-forget: run in the background and post the answer to response_url. */
export function dispatch(o: { slackUserId: string; teamId: string; text: string; responseUrl: string; inChannel?: boolean; replaceOriginal?: boolean }) {
  const p = (async () => {
    const answer = await run(o.slackUserId, o.teamId, o.text);
    await respond(o.responseUrl, {
      response_type: o.inChannel ? "in_channel" : "ephemeral",
      replace_original: !!o.replaceOriginal,
      text: (o.inChannel ? `_/mdp ${o.text.slice(0, 80)}_\n` : "") + answer.slice(0, 3900),
    });
  })().catch((e) => console.error("Slack dispatch failed", { error: e instanceof Error ? e.message : "UnknownError" }));
  inflight.add(p);
  void p.finally(() => inflight.delete(p));
}

/** Tests: wait for background commands. */
export const settle = () => Promise.allSettled([...inflight]);

export async function acknowledge(slackUserId: string, teamId: string, responseUrl: string, original?: string) {
  const user = await identity.resolve(slackUserId, teamId);
  if (!user) {
    await respond(responseUrl, { replace_original: false, ...(await refuse(slackUserId, teamId, "alert acknowledge")) });
    return;
  }
  await audit(user.id, "slack.alert.ack", slackUserId, (original ?? "").slice(0, 200));
  await respond(responseUrl, { response_type: "in_channel", replace_original: false, text: `:eyes: Acknowledged by @${user.username}` });
}
