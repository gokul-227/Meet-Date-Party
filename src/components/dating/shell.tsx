"use client";
// Frame around every dating screen: the host app's top bar, a dating rail on desktop and dating tabs on phones.
import { useContext, useEffect } from "react";
import HostLink from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bell, GalleryHorizontalEnd, Heart, MessagesSquare, Settings, ShieldCheck, SlidersHorizontal, Star, UserRound, Users, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui/cx";
import { SocialShell } from "../social-shell";
import { MATCH_PAGE, MatchesContext, SocialContext, unreadChats, useApp, useLoad, type Match } from "./context";
import { filterSummary } from "./options";
import { Face } from "./parts";

type Item = { to: string; label: string; icon: LucideIcon; tab?: string };
const NAV: Item[] = [
  { to: "/discover", label: "Discover", icon: GalleryHorizontalEnd },
  { to: "/likes", label: "Likes", icon: Heart },
  { to: "/matches", label: "Matches", icon: Users },
  { to: "/messages", label: "Chats", icon: MessagesSquare },
  { to: "/profile", label: "Your dating profile", icon: UserRound, tab: "Profile" },
];
const MORE: Item[] = [
  { to: "/preferences", label: "Preferences", icon: SlidersHorizontal },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/safety", label: "Safety center", icon: ShieldCheck },
  { to: "/plans", label: "Membership", icon: Star },
  { to: "/settings", label: "Settings", icon: Settings },
];
export const HUB_LINKS = MORE;
const PROFILE_TAB = ["/profile", "/preferences", "/notifications", "/plans", "/checkout", "/safety", "/settings", "/account"];

/** Links in the host top bar use the Next router; tell the dating router when they change the address. */
function useHostNavigation() {
  const path = usePathname(),
    query = useSearchParams().toString();
  const loc = useLocation(),
    nav = useNavigate();
  useEffect(() => {
    if (!window.location.pathname.startsWith("/dating")) return;
    const target = window.location.pathname.slice("/dating".length) || "/";
    if (target !== loc.pathname || window.location.search !== loc.search) nav(target + window.location.search, { replace: true });
    // Only a host-side change should trigger this; the dating router updates the address itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, query]);
}

export function DatingShell({ children }: { children: React.ReactNode }) {
  const social = useContext(SocialContext),
    { me } = useApp(),
    loc = useLocation();
  const matches = useLoad<{ items: Match[] }>("/matches?limit=" + MATCH_PAGE);
  useHostNavigation();
  const unread = unreadChats(matches.data?.items);
  const wizard = loc.pathname.startsWith("/onboarding"),
    chats = loc.pathname.startsWith("/messages"),
    openChat = /^\/messages\/./.test(loc.pathname);
  const f = filterSummary(me!.preferences);
  const row = (d: Item) => (
    <NavLink key={d.to} to={d.to} className={({ isActive }) => cx("dt-nav", isActive && "is-active")} title={chats ? d.label : undefined}>
      <span className="dt-ico" aria-hidden="true">
        <d.icon size={20} />
      </span>
      <span className="dt-nav__label">{d.label}</span>
      {d.to === "/messages" && unread > 0 && (
        <span className="dt-count" aria-label={`${unread} unread`}>
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </NavLink>
  );
  return (
    <MatchesContext.Provider value={matches}>
      <SocialShell user={social} activeRoute={"/dating" + loc.pathname} layout="full">
        <div className={cx("dt-app", chats && "dt-app--chats", openChat && "dt-app--open-chat", wizard && "dt-app--wizard")}>
          <aside className="dt-rail" aria-label="Dating">
            <div className="dt-rail__me">
              <Face p={me} size={40} />
              <div>
                <strong>Dating</strong>
                <small>{!me!.complete ? "Profile not finished" : me!.visible ? "Visible in Discover" : "Paused"}</small>
              </div>
            </div>
            <nav aria-label="Dating navigation">
              {NAV.map(row)}
              <hr />
              {MORE.map(row)}
            </nav>
            {!chats && (
              <div className="dt-rail__filters">
                <h2>
                  Your filters <Link to="/preferences">Edit</Link>
                </h2>
                <dl>
                  <dt>Show me</dt>
                  <dd>{f.who}</dd>
                  <dt>Age</dt>
                  <dd>{f.age}</dd>
                  <dt>Distance</dt>
                  <dd>{f.distance}</dd>
                  {f.goals && (
                    <>
                      <dt>Goal</dt>
                      <dd>{f.goals}</dd>
                    </>
                  )}
                </dl>
              </div>
            )}
          </aside>
          <nav className="dt-tabs" aria-label="Dating sections">
            {NAV.map((d) => {
              const on = d.tab ? PROFILE_TAB.some((x) => loc.pathname.startsWith(x)) : loc.pathname.startsWith(d.to);
              return (
                <Link key={d.to} to={d.to} className={cx("dt-tab", on && "is-active")} aria-current={on ? "page" : undefined}>
                  <span className="dt-tab__icon">
                    <d.icon size={20} aria-hidden="true" />
                    {d.to === "/messages" && unread > 0 && (
                      <span className="dt-count" aria-label={`${unread} unread`}>
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </span>
                  {d.tab ?? d.label}
                </Link>
              );
            })}
          </nav>
          <div className="dt-main">
            {!me!.email_verified && (
              <div className="dt-note dt-note--warning">
                Confirm your email in <HostLink href="/settings">account settings</HostLink> before you finish your dating profile.
              </div>
            )}
            {!me!.complete && !wizard && !loc.pathname.startsWith("/discover") && (
              <div className="dt-note dt-note--info">
                Your dating profile is not finished. <Link to="/onboarding">Finish it to join Discover</Link>
              </div>
            )}
            {children}
          </div>
        </div>
      </SocialShell>
    </MatchesContext.Provider>
  );
}
