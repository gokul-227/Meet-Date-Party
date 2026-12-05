// Links a WorkOS AuthKit user to MDP's own User (the RAP user_identities pattern), keeping MDP's roles.
import type { PrismaClient } from "@prisma/client";
import { linkOrCreate } from "./oauth";
import type { WorkOSUser } from "./workos";

type Db = Pick<PrismaClient, "oAuthAccount" | "user" | "$transaction">;
/**
 * - Known WorkOS user id -> that MDP user.
 * - Verified email matching an MDP user -> link (an ADMIN stays ADMIN; nothing about the user changes).
 * - Unverified email matching a user -> refused (account takeover guard).
 * - Otherwise -> new MDP user pending /complete-profile.
 */
export async function linkWorkOSUser(db: Db, wu: WorkOSUser) {
  const r = await linkOrCreate(db, {
    provider: "workos",
    providerAccountId: wu.id,
    email: wu.email,
    emailVerified: wu.emailVerified,
    name: wu.name,
  });
  return { user: r.user, created: r.created, kind: r.kind };
}
