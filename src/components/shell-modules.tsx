"use client";
// Section menus for the app shell. On these pages the left column shows the section's own menu (like a groups or
// events hub) instead of the general shortcuts, so the content gets the full width. The general list stays one click
// away under "All of Meet-Date-Party", and phones and tablets get the same links as a scrolling row above the page.
import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  CalendarDays,
  CalendarRange,
  Compass,
  CreditCard,
  Database,
  DollarSign,
  FileText,
  FileUp,
  Handshake,
  Globe2,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  MapPin,
  Martini,
  MessageCircle,
  MessagesSquare,
  Music2,
  Plus,
  Search,
  Heart,
  Star,
  Store,
  Clapperboard,
  Sparkles,
  UserPlus,
  Settings,
  ShieldCheck,
  SunMoon,
  Ticket,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
  Flag,
} from "lucide-react";
import { COMMUNITY_CATEGORIES, EVENT_CATEGORIES } from "@/lib/discovery/taxonomy";
import { CategoryGlyph } from "./category-icons";
import { useRequireAuth } from "./auth-gate";
import { OUTING_KIND_LABELS } from "./discovery/outing-kinds";

/** `group` starts a named group in the desktop menu; the phone row shows every item in the same order. */
type Item = { href: string; label: string; icon: LucideIcon; group?: string };
export type ShellModule = {
  id: string;
  title: string;
  items: Item[];
  create?: { href: string; label: string };
  /** A second way to create, shown as a row under the Create button (e.g. adding many events at once). */
  createMore?: { href: string; label: string; hint: string };
  search?: { action: string; placeholder: string; hidden?: Record<string, string> };
  categories?: { title: string; items: { href: string; label: string; category: string }[] };
};

const sentence = (s: string) => s.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const categoryLabel = (s: string) => (s === "AI" ? "AI" : sentence(s));
const POPULAR_EVENT_TYPES = ["concert", "nightlife", "food-drink", "art", "theatre", "film", "sports", "workshop", "social", "singles", "networking", "family"];

const EVENTS: ShellModule = {
  id: "events",
  title: "Events",
  items: [
    { href: "/events", label: "All events", icon: CalendarDays },
    { href: "/discover", label: "What's on", icon: Compass },
    { href: "/discover/web", label: "From around the web", icon: Globe2 },
    { href: "/events/tickets", label: "Your events", icon: Ticket, group: "Your plans" },
    { href: "/events/calendar", label: "Calendar", icon: CalendarRange },
    { href: "/saved", label: "Saved", icon: Bookmark },
    { href: "/nightlife", label: "Nightlife", icon: Music2, group: "Places" },
    { href: "/nightlife/clubs", label: "Clubs and bars", icon: Martini },
    { href: "/venues", label: "Places map", icon: MapPin },
    { href: "/venues/favorites", label: "Saved places", icon: Bookmark },
    { href: "/cities", label: "Cities", icon: Globe2 },
    { href: "/organizers", label: "Organisers", icon: Store },
  ],
  create: { href: "/events/new", label: "Create new event" },
  createMore: { href: "/events/import", label: "Add many events", hint: "Connect a calendar, upload a file or paste a table" },
  search: { action: "/events", placeholder: "Search events" },
  categories: {
    title: "Event types",
    items: POPULAR_EVENT_TYPES.map((slug) => ({ href: `/events?category=${slug}`, label: EVENT_CATEGORIES.find(([s]) => s === slug)![1], category: slug })),
  },
};
/** Places, nightlife and cities: the Events menu, with "Add a place" as the thing to create. */
const PLACES: ShellModule = {
  ...EVENTS,
  create: { href: "/venues/new", label: "Add a place" },
  createMore: undefined,
  categories: undefined,
  search: { action: "/discover/search", placeholder: "Search events and places" },
};
const PEOPLE: ShellModule = {
  id: "people",
  title: "People",
  items: [
    { href: "/people", label: "Meet people", icon: Users },
    { href: "/dating/discover", label: "Dating", icon: Heart },
    { href: "/go-together", label: "Go together", icon: Handshake },
    { href: "/go-together/settings", label: "Who can ask you", icon: LockKeyhole },
    { href: "/communities", label: "Communities", icon: UsersRound, group: "Groups" },
    { href: "/groups", label: "Your groups", icon: MessagesSquare },
    { href: "/networking", label: "Networking", icon: BriefcaseBusiness },
    { href: "/invite", label: "Invite friends", icon: UserPlus, group: "Your friends" },
  ],
  create: { href: "/go-together/new", label: "Plan an outing" },
};
const COMMUNITIES: ShellModule = {
  ...PEOPLE,
  create: { href: "/communities/new", label: "Create community" },
  search: { action: "/communities", placeholder: "Search communities" },
  categories: {
    title: "Categories",
    items: COMMUNITY_CATEGORIES.map((c) => ({ href: `/communities?category=${c}`, label: categoryLabel(c), category: c })),
  },
};
const TOGETHER: ShellModule = {
  ...PEOPLE,
  categories: {
    title: "Kinds of outing",
    items: Object.entries(OUTING_KIND_LABELS).map(([k, v]) => ({ href: `/go-together?kind=${k}`, label: v, category: k })),
  },
};
const CREATOR_ITEMS: Item[] = [
  { href: "/explore", label: "Discover creators", icon: Star },
  { href: "/videos", label: "Videos", icon: Clapperboard },
];
const CREATOR_YOURS: Item[] = [
  { href: "/subscriptions", label: "Your subscriptions", icon: CreditCard },
  { href: "/bookmarks", label: "Saved posts", icon: Bookmark },
];
const VISITOR_CREATORS: ShellModule = { id: "creators", title: "Creators", items: CREATOR_ITEMS };
/** Every member can post; the studio opens once they have a creator page. */
const CREATORS: ShellModule = {
  id: "creators",
  title: "Creators",
  items: [
    ...CREATOR_ITEMS,
    ...CREATOR_YOURS,
    { href: "/creator/posts", label: "Your posts", icon: FileText, group: "Create" },
    { href: "/creator/settings", label: "Become a creator", icon: Sparkles },
  ],
  create: { href: "/creator/posts/new", label: "Write a post" },
};
const STUDIO: ShellModule = {
  id: "creators",
  title: "Creators",
  items: [
    ...CREATOR_ITEMS,
    ...CREATOR_YOURS,
    { href: "/creator/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Creator studio" },
    { href: "/creator/posts", label: "Your posts", icon: FileText },
    { href: "/creator/subscribers", label: "Subscribers", icon: Users },
    { href: "/creator/earnings", label: "Earnings", icon: DollarSign },
    { href: "/creator/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/creator/messages", label: "Messages", icon: MessageCircle },
    { href: "/creator/settings", label: "Creator profile", icon: Settings },
  ],
  create: { href: "/creator/posts/new", label: "Write a post" },
};
/** The Inbox opens from the message icon at the top; this row switches between its parts. */
export const INBOX: ShellModule = {
  id: "inbox",
  title: "Inbox",
  items: [
    { href: "/messages", label: "Messages", icon: MessageCircle },
    { href: "/chats", label: "Group chats", icon: MessagesSquare },
    { href: "/dating/messages", label: "Dating chats", icon: Heart },
  ],
};
const SETTINGS: ShellModule = {
  id: "settings",
  title: "Settings",
  items: [
    { href: "/settings#profile", label: "Profile", icon: UserRound },
    { href: "/settings#notifications", label: "Notifications", icon: Bell },
    { href: "/settings#privacy", label: "Privacy and safety", icon: ShieldCheck },
    { href: "/settings#appearance", label: "Appearance", icon: SunMoon },
    { href: "/settings#sign-in", label: "Sign-in and email", icon: KeyRound },
    { href: "/settings#appeals", label: "Report decisions", icon: Flag },
    { href: "/settings#billing", label: "Subscriptions", icon: CreditCard },
    { href: "/settings#account", label: "Your data and account", icon: Database },
  ],
};

/** The section menu for a route, or null when the page keeps the general shortcuts. */
export function moduleFor(route: string, isCreator: boolean, signedIn = true): ShellModule | null {
  const [head, second] = route.split("/").filter(Boolean);
  if (head === "events" || head === "organizers" || head === "artists" || head === "saved") return EVENTS;
  if (head === "discover" || head === "venues" || head === "nightlife" || head === "cities") return PLACES;
  if (head === "communities" || head === "groups") return COMMUNITIES;
  if (head === "go-together" || head === "outings") return TOGETHER;
  if (head === "people" || head === "networking" || head === "invite") return PEOPLE;
  if (head === "explore" || head === "creators" || head === "videos" || head === "subscriptions" || head === "bookmarks" || (head === "creator" && second !== "messages"))
    return !signedIn ? VISITOR_CREATORS : isCreator ? STUDIO : CREATORS;
  if (head === "messages" || head === "chats" || head === "creator") return INBOX;
  if (head === "settings") return SETTINGS;
  return null;
}

/** The menu entry for the current page: exact match, or the section home on its detail pages. */
function activeHref(m: ShellModule, route: string, hash: string) {
  if (m.id === "settings") return "/settings" + (hash || "#profile");
  const exact = m.items.find((i) => i.href === route);
  if (exact) return exact.href;
  if (route === m.create?.href) return "";
  const parent = m.items.filter((i) => route.startsWith(i.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  return parent?.href ?? "";
}
function useHash() {
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    // Read after hydration: the server never sees the hash.
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return hash;
}
function ItemLink({ i, on, onActive, children, className }: { i: Item; on: boolean; onActive?: (el: HTMLAnchorElement | null) => void; children: ReactNode; className: string }) {
  const props = { className: className + (on ? " is-active" : ""), "aria-current": on ? ("page" as const) : undefined, ref: on ? onActive : undefined };
  // Same-page sections use a plain anchor so the browser scrolls and reports the hash.
  return i.href.includes("#") ? (
    <a href={i.href.slice(i.href.indexOf("#"))} {...props}>
      {children}
    </a>
  ) : (
    <Link href={i.href} {...props}>
      {children}
    </Link>
  );
}
function CreateLink({ create, signedIn, className, short }: { create: { href: string; label: string }; signedIn: boolean; className: string; short?: boolean }) {
  const gate = useRequireAuth();
  return (
    <Link
      className={className}
      href={create.href}
      aria-label={short ? create.label : undefined}
      onClick={(e) => {
        if (signedIn) return;
        e.preventDefault();
        gate({ action: "create", title: "Sign up to " + create.label.toLowerCase(), payload: { kind: "nav", href: create.href } });
      }}
    >
      <Plus size={18} aria-hidden="true" /> <span>{create.label}</span>
    </Link>
  );
}

/** Desktop: the section menu at the top of the left column. */
export function ModuleNav({ m, route, signedIn }: { m: ShellModule; route: string; signedIn: boolean }) {
  const active = activeHref(m, route, useHash());
  return (
    <div className="mdp-module">
      <h2>{m.title}</h2>
      {m.search && (
        <form className="mdp-module__search" role="search" aria-label={m.search.placeholder} action={m.search.action}>
          <Search size={16} aria-hidden="true" />
          <input name="q" type="search" aria-label={m.search.placeholder} placeholder={m.search.placeholder} maxLength={80} />
        </form>
      )}
      <nav aria-label={m.title + " menu"} className="mdp-shortcuts">
        {m.items.map((i) => (
          <Fragment key={i.href}>
            {i.group && <h3 className="mdp-module__group">{i.group}</h3>}
            <ItemLink i={i} on={i.href === active} className="mdp-shortcut">
              <span className="mdp-ico" aria-hidden="true">
                <i.icon size={20} />
              </span>
              <span className="mdp-shortcut__label">{i.label}</span>
            </ItemLink>
          </Fragment>
        ))}
      </nav>
      {m.create && <CreateLink create={m.create} signedIn={signedIn} className="ui-btn ui-btn--soft mdp-module__create" />}
      {m.createMore && (
        <Link className="mdp-shortcut mdp-module__more" href={m.createMore.href}>
          <span className="mdp-ico" aria-hidden="true">
            <FileUp size={20} />
          </span>
          <span className="mdp-shortcut__label">
            {m.createMore.label}
            <small>{m.createMore.hint}</small>
          </span>
        </Link>
      )}
      {m.categories && (
        <nav aria-label={m.categories.title} className="mdp-module__cats">
          <h3>{m.categories.title}</h3>
          <ul>
            {m.categories.items.map((c) => (
              <li key={c.href}>
                <Link href={c.href}><CategoryGlyph category={c.category} />{c.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

/** Tablets and phones: the same menu as one scrolling row above the page. */
export function ModuleBar({ m, route, signedIn }: { m: ShellModule; route: string; signedIn: boolean }) {
  const active = activeHref(m, route, useHash());
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>(".is-active");
    if (el && row.current) row.current.scrollLeft = el.offsetLeft - 12;
  }, [active]);
  return (
    <div className="mdp-modulebar">
      <nav ref={row} aria-label={m.title}>
        {m.items.map((i) => (
          <ItemLink key={i.href} i={i} on={i.href === active} className="mdp-modulebar__item">
            <i.icon size={18} aria-hidden="true" />
            {i.label}
          </ItemLink>
        ))}
      </nav>
      {m.create && route !== m.create.href && <CreateLink create={m.create} signedIn={signedIn} short className="mdp-modulebar__create" />}
    </div>
  );
}
