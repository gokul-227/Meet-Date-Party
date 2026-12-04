"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { LEGAL_LINKS } from "@/lib/legal";
import { useRouter } from "next/navigation";
import {
  Home,
  Compass,
  Bell,
  MessageCircle,
  Bookmark,
  Users,
  Settings,
  Heart,
  Search,
  Menu,
  X,
  ChevronDown,
  ShieldCheck,
  LogOut,
  PanelTop,
  Sparkles,
  ArrowUpRight,
  Image as ImageIcon,
  CalendarDays,
  Music2,
  MapPin,
  UsersRound,
  Star,
  Clapperboard,
  Handshake,
} from "lucide-react";
import { CitySelector, CreateMenu } from "./discovery/shell-widgets";
import { Avatar } from "./avatar";
import { api } from "@/lib/client";
import "./social-shell-mobile.css";

type Unread = { messages: number; notifications: number };
/** Polls the unread-counts API while signed in; refreshes on focus. */
function useUnread(signedIn: boolean): Unread {
  const [counts, setCounts] = useState<Unread>({ messages: 0, notifications: 0 });
  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    const load = () =>
      api<Unread>("unread-counts")
        .then((c) => alive && setCounts(c))
        .catch(() => {});
    load();
    const t = setInterval(load, 60000);
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("focus", load);
    };
  }, [signedIn]);
  return counts;
}
const badgeText = (n: number) => (n > 99 ? "99+" : String(n));
const withCount = (label: string, n: number) =>
  n > 0 ? `${label}, ${n} unread` : label;
function Badge({ n }: { n: number }) {
  return n > 0 ? (
    <span className="mdp-unread-badge" aria-hidden="true">
      {badgeText(n)}
    </span>
  ) : null;
}

export type SocialUser = {
  id: string;
  name: string;
  username?: string;
  role?: string;
  avatarId?: string | null;
};
export type SocialShellProps = {
  user: SocialUser | null;
  activeRoute: string;
  children: ReactNode;
  rightRail?: ReactNode;
  onLogout?: () => void | Promise<void>;
};
const destinations = [
  ["Home", "/home", Home],
  ["Discover", "/discover", Compass],
  ["Dating", "/dating/discover", Heart],
  ["Find Someone to Go With", "/go-together", Handshake],
  ["Events", "/events", CalendarDays],
  ["Nightlife", "/nightlife", Music2],
  ["Venues", "/venues", MapPin],
  ["Communities", "/communities", UsersRound],
  ["Creators", "/explore", Star],
  ["Videos", "/videos", Clapperboard],
  ["Messages", "/messages", MessageCircle],
  ["Saved", "/saved", Bookmark],
  ["Groups", "/groups", Users],
  ["Settings", "/settings", Settings],
] as const;
export function SocialShell({
  user,
  activeRoute,
  children,
  rightRail,
  onLogout,
}: SocialShellProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false),
    [accountOpen, setAccountOpen] = useState(false),
    [error, setError] = useState("");
  const unread = useUnread(!!user);
  const countFor = (href: string) =>
    href === "/messages" ? unread.messages : href === "/notifications" ? unread.notifications : 0;
  async function logout() {
    try {
      if (onLogout) await onLogout();
      else {
        await api("auth/logout", {});
        router.push("/login");
        router.refresh();
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const isCreator = user?.role === "CREATOR" || user?.role === "ADMIN";
  const profileHref =
    isCreator && user?.username ? "/" + user.username : "/settings";
  const menuLink = (label: string, href: string, Icon: typeof Home) => (
    <Link
      key={href}
      className={
        "mdp-nav-link" +
        (activeRoute === href || (href !== "/home" && activeRoute.startsWith(href + "/"))
          ? " mdp-selected"
          : "")
      }
      href={href}
      aria-current={activeRoute === href ? "page" : undefined}
      aria-label={countFor(href) ? withCount(label, countFor(href)) : undefined}
    >
      <span className="mdp-nav-icon mdp-badge-host">
        <Icon size={22} />
        <Badge n={countFor(href)} />
      </span>
      <span>{label}</span>
    </Link>
  );
  return (
    <div
      className="mdp-app shell"
      onClickCapture={(event) => {
        if ((event.target as HTMLElement).closest("a")) {
          setMobileOpen(false);
          setAccountOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setMobileOpen(false);
          setAccountOpen(false);
        }
      }}
    >
      <a className="mdp-skip" href="#main-content">
        Skip to main content
      </a>
      <header className="mdp-topbar">
        <div className="mdp-brand-search">
          <Link
            className="mdp-brand"
            href={user ? "/home" : "/"}
            aria-label="Meet-Date-Party home"
          >
            <span className="mdp-brand-mark">
              <Heart size={23} fill="currentColor" />
            </span>
            <span className="mdp-wordmark">
              MeetDateParty<span>Meet. Connect. Belong.</span>
            </span>
          </Link>
          <form className="mdp-global-search" action="/discover/search" role="search">
            <Search size={18} />
            <input
              aria-label="Search Meet-Date-Party"
              name="q"
              placeholder="Search events, places, people, communities"
            />
          </form>
          <CitySelector />
        </div>
        <nav className="mdp-top-navigation" aria-label="Primary navigation">
          {[
            ["Home", "/home", Home],
            ["Events", "/events", CalendarDays],
            ["Nightlife", "/nightlife", Music2],
            ["Dating", "/dating/discover", Heart],
            ["Videos", "/videos", Clapperboard],
          ].map(([name, href, Icon]) => {
            const I = Icon as typeof Home;
            const selected =
              activeRoute === href ||
              (name === "Dating" && activeRoute.startsWith("/dating")) ||
              (href !== "/home" && activeRoute.startsWith((href as string) + "/"));
            return (
              <Link
                key={name as string}
                className={selected ? "mdp-current" : ""}
                href={href as string}
                aria-label={name as string}
                aria-current={selected ? "page" : undefined}
              >
                <I size={25} />
              </Link>
            );
          })}
        </nav>
        <div className="mdp-top-actions">
          <CreateMenu isCreator={isCreator} signedIn={!!user} />
          <Link
            className="mdp-round mdp-badge-host"
            href="/messages"
            aria-label={withCount("Messages", unread.messages)}
          >
            <MessageCircle size={21} />
            <Badge n={unread.messages} />
          </Link>
          <Link
            className="mdp-round mdp-badge-host"
            href="/notifications"
            aria-label={withCount("Notifications", unread.notifications)}
          >
            <Bell size={21} />
            <Badge n={unread.notifications} />
          </Link>
          {user ? (
            <button
              className="mdp-account-trigger"
              aria-label="Account menu"
              aria-expanded={accountOpen}
              onClick={() => setAccountOpen(!accountOpen)}
            >
              <Avatar
                user={{ name: user.name, avatarId: user.avatarId ?? null }}
              />
              <ChevronDown size={12} />
            </button>
          ) : (
            <Link className="mdp-signin" href="/login">
              Sign in
            </Link>
          )}
          <button
            className="mdp-round mdp-menu-button"
            aria-label={mobileOpen ? "Close navigation" : "More navigation"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {accountOpen && (
          <div className="mdp-account-menu">
            <Link href={profileHref}>
              <Avatar
                user={
                  user
                    ? { name: user.name, avatarId: user.avatarId ?? null }
                    : null
                }
              />
              <strong>{user?.name}</strong>
            </Link>
            <Link href="/settings">
              <Settings size={18} />
              Settings & privacy
            </Link>
            <Link href="/dating/profile">
              <Heart size={18} />
              Your dating profile
            </Link>
            <Link href="/dating/safety">
              <ShieldCheck size={18} />
              Safety center
            </Link>
            <button onClick={logout}>
              <LogOut size={18} />
              Log out
            </button>
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </header>
      <div className="mdp-layout">
        <aside
          className={
            "mdp-left-sidebar" + (mobileOpen ? " mdp-mobile-open" : "")
          }
          aria-label="Community navigation"
        >
          {user ? (
            <Link className="mdp-profile-nav" href={profileHref}>
              <Avatar
                user={{ name: user.name, avatarId: user.avatarId ?? null }}
              />
              <strong>{user.name}</strong>
            </Link>
          ) : (
            <Link className="mdp-profile-nav" href="/register">
              <span className="mdp-nav-icon">
                <Users size={22} />
              </span>
              <strong>Find your people</strong>
            </Link>
          )}
          <nav aria-label="All destinations">
            {destinations.map(([name, href, Icon]) =>
              menuLink(name, href, Icon),
            )}
          </nav>
          <div className="mdp-shortcuts">
            <h2>Your shortcuts</h2>
            {menuLink(
              isCreator ? "Creator studio" : "Become a creator",
              isCreator ? "/creator/dashboard" : "/creator/settings",
              PanelTop,
            )}
            {menuLink("Dating membership", "/dating/plans", Sparkles)}
            {menuLink("Notifications", "/notifications", Bell)}
            {menuLink("Settings & privacy", "/settings", Settings)}
            {menuLink("Safety center", "/dating/safety", ShieldCheck)}
            {user?.role === "ADMIN" && (
              <>
                {menuLink("Administration", "/admin", ShieldCheck)}
                {menuLink(
                  "Dating administration",
                  "/dating/admin",
                  ShieldCheck,
                )}
              </>
            )}
          </div>
          <footer className="mdp-sidebar-footer">
            {LEGAL_LINKS.map((l, i) => (
              <span key={l.href}>
                {i > 0 && " · "}
                <Link href={l.href}>{l.label}</Link>
              </span>
            ))}
            <p>Meet-Date-Party © {new Date().getFullYear()}</p>
          </footer>
        </aside>
        <main id="main-content" className="mdp-main" tabIndex={-1}>
          {children}
        </main>
        <aside className="mdp-right-sidebar" aria-label="Discover and connect">
          {rightRail ?? (
            <>
              <h2>A place for every connection</h2>
              <Link className="mdp-feature-card" href="/dating/discover">
                <span className="mdp-feature-icon">
                  <Heart size={26} />
                </span>
                <div>
                  <strong>Your next hello awaits.</strong>
                  <p>Meet someone who shares your kind of things.</p>
                  <span>
                    Explore dating <ArrowUpRight size={15} />
                  </span>
                </div>
              </Link>
              <Link
                className="mdp-feature-card mdp-creator-feature"
                href="/explore"
              >
                <span className="mdp-feature-icon">
                  <ImageIcon size={26} />
                </span>
                <div>
                  <strong>Get closer to your creators.</strong>
                  <p>Discover stories worth following.</p>
                  <span>
                    Find your circle <ArrowUpRight size={15} />
                  </span>
                </div>
              </Link>
              <div className="mdp-rail-safety">
                <ShieldCheck size={20} />
                <p>
                  You choose who gets close.
                  <Link href="/dating/safety">Visit the safety center</Link>
                </p>
              </div>
            </>
          )}
        </aside>
      </div>
      <nav className="mdp-mobile-nav mobile-nav" aria-label="Mobile navigation">
        {[
          ["Home", "/home", Home],
          ["Events", "/events", CalendarDays],
          ["Go Together", "/go-together", Handshake],
          ["Dating", "/dating/discover", Heart],
          ["Messages", "/messages", MessageCircle],
        ].map(([name, href, Icon]) => {
          const I = Icon as typeof Home;
          return (
            <Link
              href={href as string}
              key={name as string}
              aria-label={withCount(name as string, countFor(href as string))}
              aria-current={activeRoute === href ? "page" : undefined}
              className={
                "mdp-badge-host" +
                (activeRoute === href || activeRoute.startsWith((href as string) + "/") ||
                (name === "Dating" && activeRoute.startsWith("/dating"))
                  ? " mdp-selected"
                  : "")
              }
            >
              <I size={21} />
              <Badge n={countFor(href as string)} />
              <span>{name as string}</span>
            </Link>
          );
        })}
        <button
          aria-label="More navigation"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <Menu size={21} />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
