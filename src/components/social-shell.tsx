"use client";
// App shell (see docs/design/REDESIGN.md): fixed 56px top bar, left shortcut sidebar, centre column, right rail,
// and a bottom tab bar on phones. Layout patterns only; brand colours and icons are our own.
import { consumePendingCelebration } from "@/lib/celebrate";
import { FooterUpdates } from "@/components/footer-updates";
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import { SearchBox } from "./ui/search-box";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  ChevronDown,
  ShieldCheck,
  LogOut,
  PanelTop,
  PenSquare,
  Sparkles,
  CalendarDays,
  Music2,
  MapPin,
  UsersRound,
  Star,
  Clapperboard,
  Handshake,
  ArrowLeft,
  Moon,
  Tag,
  Inbox,
  CircleHelp,
  type LucideIcon,
  UserPlus,
  LayoutGrid,
} from "lucide-react";
import { LEGAL_LINKS } from "@/lib/legal";
import { api } from "@/lib/client";
import { CitySelector, CreateMenu, useHomeCityDefault } from "./discovery/shell-widgets";
import { Avatar } from "./ui/avatar";
import { ThemeToggle } from "./ui/theme";
import { AuthGateProvider, GatePrompts } from "./auth-gate";
import { ModuleBar, ModuleNav, moduleFor } from "./shell-modules";
import { MenuPopover, MessagesPopover, NotificationsPopover } from "./shell-popovers";
import dynamic from "next/dynamic";
import { BrandLogo } from "@/components/ui/brand-logo";
// Right rail (desktop only, client-fetched suggestions) loads after hydration, off the critical path.
const ShellRightRail = dynamic(() => import("./shell-rail").then((m) => m.ShellRightRail), { ssr: false });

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
const withCount = (label: string, n: number) => (n > 0 ? `${label}, ${n} unread` : label);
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
  /** The creator profile from /api/me (null when there is none); absent when the page did not load it. */
  creator?: unknown;
};
/**
 * layout: "feed" = 680px centre column with the right rail (Home, feeds);
 *         "rail" = the centre column fills the space next to the right rail (personal lists);
 *         "module" = the left column shows the section's own menu and the content is wide (events, places, groups ...);
 *         "wide" = wide content, no right rail (profiles, dating) - default;
 *         "full" = no sidebars at all (maps, chat, wizards).
 */
export type ShellLayout = "feed" | "rail" | "module" | "wide" | "full";
/** Personal lists that are often short: the right rail keeps real suggestions next to them. */
/** Create pages open full width (form panel on the left, live preview on the right), like creating an event. */
const CREATE_ROUTES = ["/events/new", "/go-together/new", "/outings/new", "/communities/new", "/venues/new"];
const RAIL_ROUTES = ["/notifications", "/bookmarks", "/saved", "/subscriptions", "/chats", "/videos", "/explore", "/creators", "/creator/settings"];
export type SocialShellProps = {
  user: SocialUser | null;
  activeRoute: string;
  children: ReactNode;
  rightRail?: ReactNode;
  layout?: ShellLayout;
  onLogout?: () => void | Promise<void>;
  /** True while the session is still loading: signed-out controls stay hidden so signed-in users never see "Log in" flash. */
  authPending?: boolean;
};

type Dest = { label: string; href: string; icon: LucideIcon; match?: string };
// Names shown under the phone tab icons, where a tab is about 65 px wide; the full name stays the accessible name.
const SHORT_LABEL: Record<string, string> = { Communities: "Groups", Notifications: "Alerts" };
/** Centre tabs in the top bar (flows.md section 4): Home is "what's on" (places, nightlife and cities live under it),
 *  Events holds plans and going together, Inbox holds messages, group chats and notifications. */
const TABS: Dest[] = [
  { label: "Home", href: "/home", icon: Home, match: "/home|/feed|/discover|/venues|/nightlife|/cities" },
  { label: "Events", href: "/events", icon: CalendarDays, match: "/events|/organizers|/artists|/go-together|/outings|/saved|/bookmarks" },
  { label: "Dating", href: "/dating/discover", icon: Heart, match: "/dating" },
  { label: "Communities", href: "/communities", icon: UsersRound, match: "/communities|/groups|/networking" },
  { label: "Inbox", href: "/messages", icon: Inbox, match: "/messages|/chats|/notifications|/creator/messages" },
];
const MORE: Dest[] = [
  { label: "Explore everything", href: "/everything", icon: LayoutGrid },
  { label: "What's on", href: "/discover", icon: Compass },
  { label: "Go together", href: "/go-together", icon: Handshake },
  { label: "Nightlife", href: "/nightlife", icon: Music2 },
  { label: "Venues", href: "/venues", icon: MapPin },
  { label: "Saved", href: "/saved", icon: Bookmark },
  { label: "Groups", href: "/groups", icon: Users },
  { label: "Messages", href: "/messages", icon: MessageCircle },
  { label: "Videos", href: "/videos", icon: Clapperboard },
  { label: "Creators", href: "/explore", icon: Star },
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "Settings & privacy", href: "/settings", icon: Settings },
];
const isActive = (route: string, d: Dest) => {
  if (route === d.href) return true;
  const prefixes = d.match ? d.match.split("|") : d.href === "/home" ? ["/home", "/feed"] : [d.href];
  return prefixes.some((p) => route === p || route.startsWith(p + "/"));
};

function ShortcutLink({ d, route, count = 0 }: { d: Dest; route: string; count?: number }) {
  const on = isActive(route, d);
  const Icon = d.icon;
  return (
    <Link
      className={"mdp-shortcut" + (on ? " is-active" : "")}
      href={d.href}
      aria-current={on ? "page" : undefined}
      aria-label={count ? withCount(d.label, count) : undefined}
    >
      <span className="mdp-ico mdp-badge-host" aria-hidden="true">
        <Icon size={20} />
        <Badge n={count} />
      </span>
      <span className="mdp-shortcut__label">{d.label}</span>
    </Link>
  );
}

export function SocialShell({ user, activeRoute, children, rightRail, layout, onLogout, authPending }: SocialShellProps) {
  const router = useRouter();
  // Main nav: start the full route prefetch on intent (hover, touch, keyboard focus), ~100-300 ms before the click.
  // Viewport prefetch of every tab would cost the server a full render per link per page view.
  const prefetched = useRef(new Set<string>());
  const intent = (href: string) => {
    const go = () => {
      if (prefetched.current.has(href)) return;
      prefetched.current.add(href);
      router.prefetch(href);
    };
    return { onPointerEnter: go, onTouchStart: go, onFocus: go };
  };
  const pathname = usePathname();
  const route = activeRoute || pathname || "/";
  const [drawer, setDrawer] = useState(false),
    [account, setAccount] = useState(false),
    [searchOpen, setSearchOpen] = useState(false),
    [more, setMore] = useState(false),
    [everything, setEverything] = useState(false),
    [error, setError] = useState("");
  const accountRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const unread = useUnread(!!user);
  useHomeCityDefault(!!user);
  const countFor = (href: string) =>
    href === "/messages" ? unread.messages : href === "/notifications" ? unread.notifications : 0;
  const isCreator = user?.role === "CREATOR" || user?.role === "ADMIN";
  const section = moduleFor(route, isCreator);
  const mode: ShellLayout =
    layout ?? (route === "/home" || route === "/feed" ? "feed" : CREATE_ROUTES.includes(route) ? "full" : section ? "module" : RAIL_ROUTES.includes(route) ? "rail" : "wide");
  const menu = mode === "module" ? section : null;
  // Only a creator profile has a public page; staff without one would land on a 404.
  const hasCreatorPage = user?.creator !== undefined ? !!user.creator : user?.role === "CREATOR";
  const profileHref = hasCreatorPage && user?.username ? "/" + user.username : "/settings";

  useEffect(() => {
    if (!account) return;
    const close = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccount(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [account]);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  // A job that finished on the previous page (e.g. a new community) gets its burst here, once.
  useEffect(() => {
    consumePendingCelebration();
  }, []);
  useEffect(() => {
    document.body.classList.toggle("mdp-noscroll", drawer);
    return () => document.body.classList.remove("mdp-noscroll");
  }, [drawer]);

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
  const closeAll = () => {
    setDrawer(false);
    setAccount(false);
    setSearchOpen(false);
  };
  const shortcuts: Dest[] = [
    { label: "Invite friends", href: "/invite", icon: UserPlus },
    ...(isCreator ? [] : [{ label: "Your posts", href: "/creator/posts", icon: PenSquare }]),
    { label: isCreator ? "Creator studio" : "Become a creator", href: isCreator ? "/creator/dashboard" : "/creator/settings", icon: PanelTop },
    { label: "Dating membership", href: "/dating/plans", icon: Sparkles },
    { label: "Safety center", href: "/dating/safety", icon: ShieldCheck },
  ];
  const mainList = more ? MORE : MORE.filter((d, index) => index < 5 || isActive(route, d));

  return (
    <AuthGateProvider signedIn={!!user} pending={!!authPending && !user}>
    <div
      className={"mdp-app shell mdp-layout--" + mode}
      onClickCapture={(event) => {
        if ((event.target as HTMLElement).closest("a")) closeAll();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") closeAll();
      }}
    >
      <a className="mdp-skip" href="#main-content">
        Skip to main content
      </a>
      <header className="mdp-topbar">
        <div className={"mdp-topbar__left" + (searchOpen ? " is-searching" : "")}>
          {searchOpen ? (
            <button className="mdp-round mdp-round--ghost" aria-label="Close search" onClick={() => setSearchOpen(false)}>
              <ArrowLeft size={20} />
            </button>
          ) : (
            <Link className="mdp-brand" href={user ? "/home" : "/"} aria-label="Meet-Date-Party home">
              <BrandLogo />
              <span className="mdp-brand__word">Meet-Date-Party</span>
            </Link>
          )}
          <SearchBox key={user?.id ?? "guest"} viewerId={user?.id} inputRef={searchRef} />
          {!searchOpen && (
            <button className="mdp-round mdp-search-toggle" aria-label="Search" onClick={() => setSearchOpen(true)}>
              <Search size={20} />
            </button>
          )}
        </div>
        <nav className="mdp-tabs" aria-label="Primary navigation">
          {TABS.map((d) => {
            const on = isActive(route, d);
            const Icon = d.icon;
            return (
              <Link
                key={d.href}
                className={"mdp-tab" + (on ? " is-active" : "")}
                href={d.href}
                {...intent(d.href)}
                aria-label={withCount(d.label, countFor(d.href))}
                title={d.label}
                aria-current={on ? "page" : undefined}
              >
                <span className="mdp-badge-host">
                  <Icon size={24} strokeWidth={on ? 2.4 : 2} fill={on ? "currentColor" : "none"} fillOpacity={on ? 0.16 : 0} />
                  <Badge n={countFor(d.href)} />
                </span>
                <span className="mdp-tab__word" aria-hidden="true">{d.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mdp-topbar__right">
          {(user || !authPending) && (
            <span className="mdp-phone-only">
              <CreateMenu signedIn={!!user} />
            </span>
          )}
          {/* Computers: the menu grid opens everything plus a Create list; signed-out visitors get it too. */}
          {(user || !authPending) && (
            <span className="mdp-desk-only">
              <MenuPopover isCreator={isCreator} />
            </span>
          )}
          {/* Inbox and alerts only mean something once signed in; guests get Join free / Log in instead. */}
          {user && (
            <>
              <span className="mdp-desk-only">
                <MessagesPopover label={withCount("Messages", unread.messages)} badge={<Badge n={unread.messages} />} />
              </span>
              <span className="mdp-desk-only">
                <NotificationsPopover label={withCount("Notifications", unread.notifications)} badge={<Badge n={unread.notifications} />} />
              </span>
              <Link className="mdp-round mdp-badge-host mdp-phone-only" href="/messages" aria-label={withCount("Messages", unread.messages)} title="Messages">
                <MessageCircle size={20} />
                <Badge n={unread.messages} />
              </Link>
            </>
          )}
          {user ? (
            <div className="mdp-account" ref={accountRef}>
              <button
                className="mdp-account__trigger"
                aria-label="Account menu"
                aria-haspopup="menu"
                aria-expanded={account}
                onClick={() => setAccount(!account)}
              >
                <Avatar user={user} size={40} />
                <span className="mdp-account__chev" aria-hidden="true">
                  <ChevronDown size={12} strokeWidth={3} />
                </span>
              </button>
              {account && (
                <div className="mdp-account__menu ui-menu" role="menu" aria-label="Account">
                  <Link className="mdp-account__profile" href={profileHref} role="menuitem">
                    <Avatar user={user} size={40} />
                    <span>
                      <strong>{user.name}</strong>
                      <small>See your profile</small>
                    </span>
                  </Link>
                  <div className="ui-menu__sep" role="separator" />
                  <Link className="ui-menu__item" role="menuitem" href="/settings">
                    <span className="ui-menu__icon">
                      <Settings size={20} />
                    </span>
                    Settings &amp; privacy
                  </Link>
                  <Link className="ui-menu__item" role="menuitem" href="/help">
                    <span className="ui-menu__icon">
                      <CircleHelp size={20} />
                    </span>
                    Help and support
                  </Link>
                  <Link className="ui-menu__item" role="menuitem" href="/invite">
                    <span className="ui-menu__icon">
                      <UserPlus size={20} />
                    </span>
                    Invite friends
                  </Link>
                  <Link className="ui-menu__item" role="menuitem" href="/dating/profile">
                    <span className="ui-menu__icon">
                      <Heart size={20} />
                    </span>
                    Your dating profile
                  </Link>
                  <Link className="ui-menu__item" role="menuitem" href="/pricing">
                    <span className="ui-menu__icon">
                      <Tag size={20} />
                    </span>
                    Plans &amp; pricing
                  </Link>
                  <Link className="ui-menu__item" role="menuitem" href="/dating/safety">
                    <span className="ui-menu__icon">
                      <ShieldCheck size={20} />
                    </span>
                    Safety center
                  </Link>
                  <div className="mdp-account__theme">
                    <span className="ui-menu__item" aria-hidden="true">
                      <span className="ui-menu__icon">
                        <Moon size={20} />
                      </span>
                      Display
                    </span>
                    <ThemeToggle />
                  </div>
                  <button className="ui-menu__item" role="menuitem" onClick={logout}>
                    <span className="ui-menu__icon">
                      <LogOut size={20} />
                    </span>
                    Log out
                  </button>
                  {error && (
                    <p role="alert" className="mdp-account__error">
                      {error}
                    </p>
                  )}
                  <p className="mdp-account__legal">
                    <Link href="/pricing">Pricing</Link>
            {" · "}
            {LEGAL_LINKS.map((l, i) => (
                      <span key={l.href}>
                        {i > 0 && " · "}
                        <Link href={l.href}>{l.label}</Link>
                      </span>
                    ))}
                  </p>
                </div>
              )}
            </div>
          ) : authPending ? null : (() => {
            const safeReturn =
              pathname && pathname.startsWith("/") && !pathname.startsWith("//") && !/^\/(login|register|complete-profile|verify-email)(\/|$)/.test(pathname) && pathname !== "/"
                ? `?next=${encodeURIComponent(pathname)}`
                : "";
            return (
              <>
                <Link href={`/login${safeReturn}`}>Log in</Link>
                <Link className="ui-btn ui-btn--primary mdp-signin" rel="nofollow" href={`/register${safeReturn}`}>
                  Join free
                </Link>
              </>
            );
          })()}
        </div>
      </header>
      {drawer && <div className="mdp-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />}
      <div className="mdp-layout">
        <aside className={"mdp-left-sidebar" + (drawer ? " mdp-mobile-open" : "")} aria-label="Shortcuts">
          {user ? (
            <Link className="mdp-shortcut" href={profileHref}>
              <Avatar user={user} size={36} />
              <span className="mdp-shortcut__label">{user.name}</span>
            </Link>
          ) : authPending ? null : (
            <Link className="mdp-shortcut" rel="nofollow" href="/register">
              <span className="mdp-ico" aria-hidden="true">
                <Users size={20} />
              </span>
              <span className="mdp-shortcut__label">Create your account</span>
            </Link>
          )}
          {/* The city sits in the left column on every width (it used to be a top-bar chip); any city worldwide. */}
          <div className="mdp-drawer-city">
            <h2>Your city</h2>
            <CitySelector />
          </div>
          {menu && (
            <>
              <ModuleNav m={menu} route={route} signedIn={!!user} />
              <button className="mdp-shortcut mdp-everything" aria-expanded={everything} onClick={() => setEverything(!everything)}>
                <span className="mdp-ico" aria-hidden="true">
                  <Menu size={20} />
                </span>
                <span className="mdp-shortcut__label">All of Meet-Date-Party</span>
                <ChevronDown size={18} aria-hidden="true" style={{ transform: everything ? "rotate(180deg)" : undefined }} />
              </button>
            </>
          )}
          <div className={"mdp-global" + (menu && !everything ? " is-folded" : "")}>
          <nav aria-label="All destinations" className="mdp-shortcuts">
            <div className="mdp-drawer-tabs">
              {TABS.map((d) => (
                <ShortcutLink key={d.href} d={d} route={route} count={countFor(d.href)} />
              ))}
            </div>
            {mainList.map((d) => (
              <ShortcutLink key={d.href} d={d} route={route} count={countFor(d.href)} />
            ))}
            <button className="mdp-shortcut mdp-shortcut--more" aria-expanded={more} onClick={() => setMore(!more)}>
              <span className="mdp-ico" aria-hidden="true">
                <ChevronDown size={20} style={{ transform: more ? "rotate(180deg)" : undefined }} />
              </span>
              <span className="mdp-shortcut__label">{more ? "See less" : "See more"}</span>
            </button>
          </nav>
          <div className="mdp-sidebar-section">
            <h2>Your shortcuts</h2>
            {shortcuts.map((d) => (
              <ShortcutLink key={d.href} d={d} route={route} />
            ))}
          </div>
          </div>
          <div className="mdp-drawer-theme">
            <h2>Display</h2>
            <ThemeToggle />
          </div>
          <footer className="mdp-sidebar-footer">
            <FooterUpdates />
            <nav aria-label="Things to do" className="mdp-sidebar-footer__cities">
              <Link href="/things-to-do">Things to do</Link>
              {POPULAR_CITIES.slice(0, 6).map(([slug, name]) => (
                <span key={slug}>
                  {" · "}
                  <Link href={thingsToDoHref(slug)}>{name}</Link>
                </span>
              ))}
            </nav>
            <Link href="/pricing">Pricing</Link>
            {" · "}
            {LEGAL_LINKS.map((l, i) => (
              <span key={l.href}>
                {i > 0 && " · "}
                <Link href={l.href}>{l.label}</Link>
              </span>
            ))}
            <span> · Meet-Date-Party © {new Date().getFullYear()}</span>
          </footer>
        </aside>
        <main id="main-content" className="mdp-main" tabIndex={-1}>
          {menu && <ModuleBar m={menu} route={route} signedIn={!!user} />}
          <GatePrompts />
          {children}
        </main>
        {(mode === "feed" || mode === "rail") && (
          <aside className="mdp-right-sidebar" aria-label="Upcoming events, communities and contacts">
            {rightRail ?? <ShellRightRail user={user} events={activeRoute !== "/home"} />}
          </aside>
        )}
      </div>
      <nav className="mdp-bottom-nav mobile-nav" aria-label="Mobile navigation">
        {[
          // Visitors have a Discover tab of their own here, so Home does not light up with it.
          user || authPending ? TABS[0] : { ...TABS[0], match: "/home|/feed" },
          TABS[1],
          TABS[2],
          TABS[3],
          user || authPending
            ? { label: "Notifications", href: "/notifications", icon: Bell }
            : { label: "Discover", href: "/discover", icon: Compass, match: "/discover|/venues|/nightlife|/cities" },
        ].map((d) => {
          const on = isActive(route, d);
          const Icon = d.icon;
          const c = countFor(d.href);
          return (
            <Link
              href={d.href}
              key={d.href}
              {...intent(d.href)}
              aria-label={withCount(d.label, c)}
              aria-current={on ? "page" : undefined}
              className={"mdp-badge-host" + (on && !drawer ? " is-active" : "")}
            >
              <Icon size={24} strokeWidth={on ? 2.4 : 2} />
              <Badge n={c} />
              <span aria-hidden="true">{SHORT_LABEL[d.label] ?? d.label}</span>
            </Link>
          );
        })}
        <button type="button" aria-label="Menu" aria-expanded={drawer} className={drawer ? "is-active" : ""} onClick={() => setDrawer(!drawer)}>
          {user ? <Avatar user={user} size={26} /> : <Menu size={24} aria-hidden="true" />}
          <span>Menu</span>
        </button>
      </nav>
    </div>
    </AuthGateProvider>
  );
}

