"use client";
// "Explore everything": every feature on one page, grouped by the job it does (data: src/lib/feature-map.ts).
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bell, Bookmark, BriefcaseBusiness, CalendarDays, CalendarPlus, CalendarRange, Clapperboard, Clock3, Compass, FileUp,
  Flag, Globe2, Handshake, Heart, HelpCircle, Home, LifeBuoy, Lightbulb, LockKeyhole, Map, MapPin, MapPinPlus,
  Martini, MessageCircle, MessagesSquare, Music2, PenSquare, Search, Settings, ShieldCheck, Sparkles, Star, Store, Ticket,
  UserPlus, Users, UsersRound, type LucideIcon,
} from "lucide-react";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import "@/app/place-journey.css";
import { FEATURE_GROUPS } from "@/lib/feature-map";

const ICONS: Record<string, LucideIcon> = {
  compass: Compass, calendar: CalendarDays, map: Map, lightbulb: Lightbulb, music: Music2, martini: Martini, pin: MapPin,
  globe: Globe2, search: Search, handshake: Handshake, users: UsersRound, "users-round": Users, briefcase: BriefcaseBusiness,
  heart: Heart, star: Star, "user-plus": UserPlus, ticket: Ticket, "calendar-range": CalendarRange, bookmark: Bookmark,
  home: Home, message: MessageCircle, messages: MessagesSquare, bell: Bell, clock: Clock3, clapperboard: Clapperboard,
  "calendar-plus": CalendarPlus, "file-up": FileUp, "pin-plus": MapPinPlus, store: Store, pen: PenSquare, sparkles: Sparkles,
  settings: Settings, lock: LockKeyhole, shield: ShieldCheck, help: HelpCircle, flag: Flag, "life-buoy": LifeBuoy,
};

/** Each group keeps one category colour on every visit (tokens --cat-*). */
const TONES: Record<string, string> = { find: "pink", people: "violet", plans: "orange", talk: "blue", create: "amber", account: "green" };

/** The photo behind the first feature of each group. */
const PHOTOS: Record<string, string> = { find: "head-events", people: "head-people", plans: "head-plans", talk: "head-party", create: "head-night", account: "head-city" };

export function EverythingPage({ signedIn }: { signedIn: boolean }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const groups = useMemo(
    () =>
      FEATURE_GROUPS.map((g) => ({
        ...g,
        items: needle ? g.items.filter((f) => (f.label + " " + f.what + " " + g.title).toLowerCase().includes(needle)) : g.items,
      })).filter((g) => g.items.length > 0),
    [needle],
  );
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <div className="mdp-fill evr">
      <header className="evj-head">
        <h1>What do you want to do?</h1>
      </header>
      <div className="evj-search" role="search">
        <Search size={22} aria-hidden="true" />
        <input type="search" aria-label="Find a feature" placeholder="Tickets, chat, map" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <nav className="evj-row evj-types" aria-label="Sections on this page">
        {FEATURE_GROUPS.map((g, i) => (
          <a key={g.id} href={`#${g.id}`} data-hue={i % 6}>
            {g.title}
          </a>
        ))}
      </nav>
      {!signedIn && (
        <p className="evr-note">
          Look around freely. Items marked <em>Free account</em> need you to <Link href="/join?next=/everything">join free</Link> or <Link href="/login?next=/everything">log in</Link>.
        </p>
      )}
      <p className="evr-count" role="status">
        {needle ? (count ? `${count} ${count === 1 ? "feature matches" : "features match"} “${q.trim()}”` : "") : ""}
      </p>
      {groups.length === 0 && (
        <section className="goj-first">
          <h2>Nothing called “{q.trim()}”</h2>
          <p>Try a shorter word, or look through events, places and people.</p>
          <div className="mdp-actions">
            <Link className="mdp-btn mdp-primary" href={`/discover/search?q=${encodeURIComponent(q.trim())}`}>
              Search everywhere
            </Link>
            <button type="button" className="mdp-btn mdp-primary" onClick={() => setQ("")}>
              Show all features
            </button>
          </div>
        </section>
      )}
      {groups.map((g) => (
        <section key={g.id} className="evr-group" data-tone={TONES[g.id] ?? "pink"} aria-labelledby={`evr-${g.id}`}>
          <h2 id={`evr-${g.id}`}>
            <span id={g.id} className="evr-anchor" />
            {g.title}
          </h2>
          <ul className="evr-grid">
            {g.items.map((f, i) => {
              const lead = i === 0 && !needle;
              const Icon = ICONS[f.icon] ?? Compass;
              return (
                <li key={f.href} className={lead ? "evr-lead" : undefined}>
                  <Link className={`evr-item${lead ? " evr-item--lead" : ""}`} href={f.href}>
                    {lead && <Image src={`/photos/${PHOTOS[g.id] ?? "head-party"}-640.avif`} alt="" fill sizes="(max-width: 720px) 100vw, 480px" unoptimized />}
                    <span className="evr-item__ico" aria-hidden="true">
                      <Icon size={24} />
                    </span>
                    <span className="evr-item__text">
                      <strong>{f.label}</strong>
                      <span>{f.what}</span>
                      {f.account && !signedIn && <small className="evr-item__tag">Free account</small>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
