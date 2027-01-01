"use client";
// Top-bar popovers on computers: the menu grid (everything, plus a Create list), messages and notifications.
// Each opens a panel under its round button instead of a new page; "See all" opens the page.
// Panels load their rows only when opened, so the shell stays light on every page.
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  Bookmark,
  BriefcaseBusiness,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Clapperboard,
  Clock3,
  Compass,
  FileUp,
  Globe2,
  Handshake,
  Heart,
  LayoutGrid,
  MapPin,
  MapPinPlus,
  Martini,
  MessageCircle,
  MessagesSquare,
  Music2,
  PenSquare,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Ticket,
  UserPlus,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/client";
import type { Conversation, NotificationDTO } from "@/lib/types";
import { Avatar } from "./ui/avatar";
import { CitySelector } from "./discovery/shell-widgets";
import { NOTIFICATION_ICONS, isDating, notificationText } from "./pages/notifications-page";
import { timeAgo } from "./pages/time";

/** One round top-bar button with its panel. Closes on a click outside, on Escape (focus returns) and on any link. */
function TopPopover({
  label,
  icon,
  badge,
  wide,
  children,
}: {
  label: string;
  icon: ReactNode;
  badge?: ReactNode;
  wide?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    box.current?.querySelector<HTMLElement>(".mdp-pop__panel a, .mdp-pop__panel button")?.focus();
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);
  const close = () => setOpen(false);
  return (
    <div
      className="mdp-pop"
      ref={box}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest(".mdp-pop__panel a")) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className={"mdp-round mdp-badge-host" + (open ? " is-open" : "")}
        aria-label={label}
        title={label.replace(/, \d+ unread$/, "")}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {icon}
        {badge}
      </button>
      {open && (
        <div id={id} className={"mdp-pop__panel" + (wide ? " mdp-pop__panel--wide" : "")} role="dialog" aria-label={label.replace(/, \d+ unread$/, "")}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

type Row = { label: string; href: string; icon: LucideIcon; hint?: string };
const MENU_GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: "People",
    rows: [
      { label: "Meet people", href: "/people", icon: Users, hint: "Every way to find your people" },
      { label: "Dating", href: "/dating/discover", icon: Heart, hint: "Optional, 18+ only" },
      { label: "Go together", href: "/go-together", icon: Handshake, hint: "Find people to go out with" },
      { label: "Communities", href: "/communities", icon: UsersRound, hint: "Groups with posts, events and a chat" },
      { label: "Your groups", href: "/groups", icon: MessagesSquare },
      { label: "Networking", href: "/networking", icon: BriefcaseBusiness },
      { label: "Invite friends", href: "/invite", icon: UserPlus },
    ],
  },
  {
    title: "Events",
    rows: [
      { label: "All events", href: "/events", icon: CalendarDays, hint: "Concerts, parties, workshops and more" },
      { label: "What's on", href: "/discover", icon: Compass, hint: "Events, places and nightlife near you" },
      { label: "Your events", href: "/events/tickets", icon: Ticket },
      { label: "Calendar", href: "/events/calendar", icon: CalendarRange },
      { label: "Saved", href: "/saved", icon: Bookmark },
      { label: "Nightlife", href: "/nightlife", icon: Music2, hint: "Clubs, bars and late events" },
      { label: "Clubs and bars", href: "/nightlife/clubs", icon: Martini },
      { label: "Places map", href: "/venues", icon: MapPin, hint: "Venues on a map" },
      { label: "Cities", href: "/cities", icon: Globe2, hint: "Pick any city worldwide" },
    ],
  },
  {
    title: "Creators",
    rows: [
      { label: "Discover creators", href: "/explore", icon: Star },
      { label: "Videos", href: "/videos", icon: Clapperboard },
      { label: "Your subscriptions", href: "/subscriptions", icon: Sparkles },
    ],
  },
  {
    title: "Help and safety",
    rows: [
      { label: "Safety center", href: "/dating/safety", icon: ShieldCheck },
      { label: "Plans and pricing", href: "/pricing", icon: Sparkles },
      { label: "Search", href: "/discover/search", icon: Search },
    ],
  },
];
/** The Inbox holds every way to talk; the doors stay on top of the recent conversations. */
const INBOX_DOORS: { label: string; href: string; icon: LucideIcon; tone: string }[] = [
  { label: "Messages", href: "/messages", icon: MessageCircle, tone: "pink" },
  { label: "Group chats", href: "/chats", icon: MessagesSquare, tone: "violet" },
  { label: "Dating chats", href: "/dating/messages", icon: Heart, tone: "orange" },
];

/** The Create list: the same choices as the phone's "+" button, plus importing many events. */
export function createChoices(): Row[] {
  return [
    { label: "Event", href: "/events/new", icon: CalendarPlus, hint: "One event, free to list" },
    { label: "Many events", href: "/events/import", icon: FileUp, hint: "Connect a calendar, upload a file or paste a table" },
    { label: "Outing", href: "/go-together/new", icon: Handshake, hint: "Go to something with others" },
    { label: "Community", href: "/communities/new", icon: UsersRound },
    { label: "Place", href: "/venues/new", icon: MapPinPlus, hint: "Add or claim a venue" },
    { label: "Organiser page", href: "/organizers", icon: Store },
    { label: "Story", href: "/home#stories", icon: Clock3 },
    { label: "Post", href: "/creator/posts/new", icon: PenSquare, hint: "Text, photos or a video" },
  ];
}

function RowLink({ r }: { r: Row }) {
  const Icon = r.icon;
  return (
    <Link className="mdp-pop__row" href={r.href}>
      <span className="mdp-pop__ico" aria-hidden="true">
        <Icon size={20} />
      </span>
      <span className="mdp-pop__text">
        <span>{r.label}</span>
        {r.hint && <small>{r.hint}</small>}
      </span>
    </Link>
  );
}

export function MenuPopover({ isCreator }: { isCreator: boolean }) {
  return (
    <TopPopover label="Menu" icon={<LayoutGrid size={20} aria-hidden="true" />} wide>
      {() => (
        <>
          <div className="mdp-pop__head">
            <h2 className="mdp-pop__title">Menu</h2>
            <CitySelector />
          </div>
          <Link className="mdp-pop__everything" href="/everything">
            <LayoutGrid size={18} aria-hidden="true" />
            <span>
              <strong>Explore everything</strong>
              <small>Every feature in one place, with a short note on what it does</small>
            </span>
          </Link>
          <div className="mdp-pop__grid">
            <div className="mdp-pop__card">
              {MENU_GROUPS.map((g) => (
                <section key={g.title} aria-label={g.title}>
                  <h3>{g.title}</h3>
                  {g.rows.map((r) => (
                    <RowLink key={r.href} r={r} />
                  ))}
                </section>
              ))}
            </div>
            <section className="mdp-pop__card mdp-pop__create" aria-label="Create">
              <h3>Create</h3>
              {createChoices().map((r) => (
                <RowLink key={r.href} r={r} />
              ))}
            </section>
          </div>
        </>
      )}
    </TopPopover>
  );
}

/** Loads a list when the panel opens; undefined while loading, null on error. */
function useOpenLoad<T>(path: string) {
  const [rows, setRows] = useState<T[] | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    api<T[]>(path)
      .then((r) => live && setRows(r))
      .catch(() => live && setRows(null));
    return () => {
      live = false;
    };
  }, [path]);
  return rows;
}

function PanelState({ rows, empty, retry }: { rows: unknown[] | null | undefined; empty: ReactNode; retry: string }) {
  if (rows === undefined)
    return (
      <div className="mdp-pop__skeleton" aria-busy="true" aria-label="Loading">
        {[0, 1, 2].map((i) => (
          <span key={i} />
        ))}
      </div>
    );
  if (rows === null)
    return (
      <p className="mdp-pop__empty" role="alert">
        This list did not load. <Link href={retry}>Open the full page</Link>
      </p>
    );
  if (rows.length === 0) return <p className="mdp-pop__empty">{empty}</p>;
  return null;
}

function MessagesPanel() {
  const rows = useOpenLoad<Conversation>("conversations");
  return (
    <>
      <div className="mdp-pop__head">
        <h2 className="mdp-pop__title">Inbox</h2>
      </div>
      <nav className="mdp-doors" aria-label="Inbox">
        {INBOX_DOORS.map((d) => (
          <Link key={d.href} href={d.href} data-tone={d.tone}>
            <span aria-hidden="true">
              <d.icon size={24} />
            </span>
            {d.label}
          </Link>
        ))}
      </nav>
      <h3 className="mdp-pop__label">Recent messages</h3>
      <PanelState rows={rows} retry="/messages" empty="No messages yet. Say hello from someone's profile or an outing." />
      {rows && rows.length > 0 && (
        <ul className="mdp-pop__list">
          {rows.slice(0, 8).map((c) => (
            <li key={c.id}>
              <Link className={"mdp-pop__person" + (c.unread ? " is-unread" : "")} href={"/messages?conversation=" + encodeURIComponent(c.id)}>
                <Avatar user={c.other} size={56} />
                <span className="mdp-pop__text">
                  <span>{c.other.name}</span>
                  <small>
                    {c.lastMessage || "No messages yet"} · {timeAgo(c.updatedAt)}
                  </small>
                </span>
                {c.unread > 0 && (
                  <span className="mdp-pop__dot">
                    <span className="sr-only">{c.unread} unread</span>
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link className="mdp-pop__all" href="/messages">
        See all messages
      </Link>
    </>
  );
}

function NotificationsPanel() {
  const rows = useOpenLoad<NotificationDTO>("notifications");
  const [tab, setTab] = useState<"all" | "unread">("all");
  const shown = (rows ?? []).filter((n) => tab === "all" || !n.readAt).slice(0, 10);
  return (
    <>
      <div className="mdp-pop__head">
        <h2 className="mdp-pop__title">Notifications</h2>
      </div>
      <div className="mdp-pop__pills" role="group" aria-label="Show">
        {(["all", "unread"] as const).map((t) => (
          <button key={t} type="button" className={"mdp-pop__pill" + (tab === t ? " is-on" : "")} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t === "all" ? "All" : "Unread"}
          </button>
        ))}
      </div>
      <PanelState rows={rows && shown} retry="/notifications" empty={tab === "unread" ? "You're all caught up." : "No notifications yet."} />
      {shown.length > 0 && (
        <ul className="mdp-pop__list">
          {shown.map((n) => {
            const kind = NOTIFICATION_ICONS[n.type] ?? { icon: Bell, tone: "brand" };
            const Icon = kind.icon;
            return (
              <li key={n.id}>
                <Link
                  className={"mdp-pop__person" + (n.readAt ? "" : " is-unread")}
                  href={n.href}
                  onClick={() => {
                    if (!n.readAt) api("notifications/read", { id: n.id }).catch(() => {});
                  }}
                >
                  <span className={"mdp-pop__type ntf-tone-" + kind.tone} aria-hidden="true">
                    <Icon size={24} />
                  </span>
                  <span className="mdp-pop__text">
                    <span>
                      {isDating(n) && <span className="ntf-tag">Dating</span>}
                      {notificationText(n)}
                    </span>
                    <small className="mdp-pop__time">{timeAgo(n.createdAt)}</small>
                  </span>
                  {!n.readAt && (
                    <span className="mdp-pop__dot">
                      <span className="sr-only">Unread</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link className="mdp-pop__all" href="/notifications">
        See all
      </Link>
    </>
  );
}

export function MessagesPopover({ label, badge }: { label: string; badge: ReactNode }) {
  return (
    <TopPopover label={label} icon={<MessageCircle size={20} aria-hidden="true" />} badge={badge}>
      {() => <MessagesPanel />}
    </TopPopover>
  );
}
export function NotificationsPopover({ label, badge }: { label: string; badge: ReactNode }) {
  return (
    <TopPopover label={label} icon={<Bell size={20} aria-hidden="true" />} badge={badge}>
      {() => <NotificationsPanel />}
    </TopPopover>
  );
}
