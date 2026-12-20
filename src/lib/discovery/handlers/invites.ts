// Invite links. Members manage only their own code and list; a visitor with a link can look up one first name.
//   GET  invites            own code (null until first used) and who joined
//   POST invites/link       get or create the own code
//   POST invites/reset      replace it
//   GET  invites/by/<code>  public, rate limited: { name } (first name only)
import { hash, HttpError, rateLimit } from "@/lib/security";
import { clientIp } from "@/lib/login-code";
import { db } from "@/lib/db";
import { inviteCodeFor, inviterByCode, joinedVia, resetInviteCode } from "@/lib/invites-server";
import { type Handler, ok, signedIn } from "../http";

export const invitesHandler: Handler = async (ctx) => {
  const [, a, b] = ctx.path;
  if (ctx.path.length > 3) return null;
  if (ctx.method === "GET" && a === "by" && b) {
    await rateLimit(`invite-lookup:${hash(clientIp(ctx.req))}`, 30, 60);
    const inviter = await inviterByCode(b);
    if (!inviter) throw new HttpError(404, "This invite link is no longer active.");
    return ok({ name: inviter.name });
  }
  if (b) return null;
  if (ctx.method === "GET" && !a) {
    const user = signedIn(ctx);
    const [own, joined] = await Promise.all([db.inviteCode.findUnique({ where: { userId: user.id }, select: { code: true } }), joinedVia(user.id)]);
    return ok({ code: own?.code ?? null, joined });
  }
  if (ctx.method === "POST" && (a === "link" || a === "reset")) {
    const user = signedIn(ctx);
    await rateLimit(`invite-${a}:${user.id}`, a === "reset" ? 5 : 60, 3600);
    return ok({ code: a === "reset" ? await resetInviteCode(user.id) : await inviteCodeFor(user.id) });
  }
  return null;
};
