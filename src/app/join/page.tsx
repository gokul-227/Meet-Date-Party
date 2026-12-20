// /join?ref=CODE[&next=/path]: landing page of a personal invite link. Public but never indexed; names nobody except
// the first name of the member whose link it is, and only while that link is active.
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Heart, UsersRound } from "lucide-react";
import { FriendsOutArt } from "@/components/artwork/scenes";
import { CodeSignIn } from "@/components/account/code-sign-in";
import { AuthGateProvider } from "@/components/auth-gate";
import { PublicBar } from "@/components/public-bar";
import { PublicFooter } from "@/components/public/kit";
import { splitRef } from "@/lib/invites";
import { inviterByCode } from "@/lib/invites-server";
import { withRef } from "@/lib/share";
import { safeNextPath } from "@/lib/login-redirect";
import { enabledProviders as builtinProviders } from "@/lib/oauth";
import { viewer } from "@/lib/security";
import { NOINDEX_FOLLOW, pageMeta } from "@/lib/seo";
import { workosActive, workosProviders } from "@/lib/workos";
import "@/app/public-kit.css";
import "./join.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  ...pageMeta("You are invited to Meet-Date-Party", "Find local events, plan outings with friends and meet people nearby. Join free with an email code.", "/join", undefined, "website", "/og/join"),
  ...NOINDEX_FOLLOW,
};

const WAYS = [
  [CalendarDays, "pk-ico", "Find something to do", "Events, venues and ideas in your city."],
  [UsersRound, "pk-ico pk-ico--violet", "Go together", "Plan outings with friends or ask to join one."],
  [Heart, "pk-ico pk-ico--pink", "Date if you like", "Dating is optional and has its own profile."],
] as const;

export default async function JoinPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ref = typeof sp.ref === "string" ? sp.ref : null;
  const target = splitRef((typeof sp.next === "string" && safeNextPath(sp.next)) || "/home").path;
  const [inviter, me] = await Promise.all([inviterByCode(ref).catch(() => null), viewer()]);
  const own = !!me && inviter?.id === me.id;
  const providers = workosActive() ? workosProviders() : builtinProviders();
  return (
    <AuthGateProvider signedIn={!!me}>
      <div className="pk">
        <PublicBar signedIn={!!me} returnTo={inviter && ref ? withRef(target, ref) : target} />
        <main className="pk-main" id="main-content">
          <div className="join-grid">
            <section className="pk-hero join-hero join-hero--stack" aria-labelledby="join-h">
              <div className="pk-hero__copy">
                <h1 id="join-h">{inviter && !own ? `${inviter.name} invited you to go out` : "Find things to do, together"}</h1>
                <p className="pk-hero__lede">Meet-Date-Party shows what is on in your city and helps you make plans with friends or new people.</p>
              </div>
              <div className="pk-hero__art">
                <FriendsOutArt />
              </div>
            </section>
            <section className="pk-card join-panel" aria-labelledby="join-panel-h">
              {me ? (
                <>
                  <h2 id="join-panel-h" className="pk-card__title">
                    {own ? "This is your own invite link" : "You already have an account"}
                  </h2>
                  <p>{own ? "Send it to friends. You will see who joined through it." : "Invite links are for new members, so there is nothing to do here."}</p>
                  <Link className="ui-btn ui-btn--primary ui-btn--lg" href={own ? "/invite" : target}>
                    {own ? "Open your invites" : "Continue"}
                  </Link>
                </>
              ) : (
                <>
                  <h2 id="join-panel-h" className="pk-card__title">
                    Join free
                  </h2>
                  {inviter ? (
                    <p>
                      {inviter.name} will see that you joined. You can switch that off in the last step, or{" "}
                      <Link className="pk-link" href={`/register${target === "/home" ? "" : `?next=${encodeURIComponent(target)}`}`}>
                        join without the invite
                      </Link>
                      .
                    </p>
                  ) : ref ? (
                    <p role="status">This invite link is no longer active. You can still join.</p>
                  ) : (
                    <p>One account for events, communities, outings and optional dating.</p>
                  )}
                  <CodeSignIn next={inviter && ref ? withRef(target, ref) : target} oauthProviders={providers} />
                </>
              )}
            </section>
          </div>
          <ul className="pk-cols pk-cols--3">
            {WAYS.map(([Icon, cls, h, p]) => (
              <li key={h} className="pk-card">
                <span className={cls} aria-hidden="true">
                  <Icon size={24} />
                </span>
                <h2 className="pk-card__title">{h}</h2>
                <p>{p}</p>
              </li>
            ))}
          </ul>
        </main>
        <PublicFooter />
      </div>
    </AuthGateProvider>
  );
}
