"use client";
// "Explore everything": every feature on one page, grouped by the job it does (data: src/lib/feature-map.ts).
import { HeadArt, type HeadArtName } from "@/components/artwork/head-art";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bell, Bookmark, BriefcaseBusiness, CalendarDays, CalendarPlus, CalendarRange, Clapperboard, Clock3, Compass, FileUp,
  Flag, Globe2, Handshake, Heart, HelpCircle, Home, LayoutGrid, LifeBuoy, Lightbulb, LockKeyhole, Map, MapPin, MapPinPlus,
  Martini, MessageCircle, MessagesSquare, Music2, PenSquare, Search, Settings, ShieldCheck, Sparkles, Star, Store, Ticket,
  UserPlus, Users, UsersRound, type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/card";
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

/** The photo on top of each group. */
const PHOTOS: Record<string, HeadArtName> = { find: "events", people: "people", plans: "plans", talk: "party", create: "night", account: "city" };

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
      <Card pad className="pg-head">
        <div className="pg-head__row">
          <span className="pg-head__icon" aria-hidden="true">
            <LayoutGrid size={22} />
          </span>
          <div>
            <h1>Explore everything</h1>
            <p>Every part of Meet-Date-Party in one place. Pick what you want to do.</p>
          </div>
        </div>
        {!signedIn && (
          <p className="evr-note">
            You can browse events, places and communities without an account. Items marked <em>Free account</em> need you
            to <Link href="/join?next=/everything">join free</Link> or <Link href="/login?next=/everything">log in</Link> first.
          </p>
        )}
        <label className="pg-search">
          <Search size={18} aria-hidden="true" />
          <span className="pg-sr">Find a feature</span>
          <input type="search" placeholder="Find a feature, e.g. tickets or chat" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <nav className="evr-jump" aria-label="Sections on this page">
          {FEATURE_GROUPS.map((g) => (
            <a key={g.id} href={`#${g.id}`}>
              {g.title}
            </a>
          ))}
        </nav>
        <HeadArt name="party" priority />
      </Card>
      <p className="evr-count" role="status">
        {needle ? (count ? `${count} ${count === 1 ? "feature matches" : "features match"} “${q.trim()}”` : "") : ""}
      </p>
      {groups.length === 0 && (
        <Card pad className="evr-empty">
          <h2>No feature matches “{q.trim()}”</h2>
          <p>
            Try a shorter word, or <Link href={`/discover/search?q=${encodeURIComponent(q.trim())}`}>search events, places and people</Link> instead.
          </p>
          <button type="button" className="ui-btn" onClick={() => setQ("")}>
            Show all features
          </button>
        </Card>
      )}
      {groups.map((g) => (
        <Card key={g.id} pad className="evr-group" data-tone={TONES[g.id] ?? "pink"} aria-labelledby={`evr-${g.id}`}>
          <header className="evr-group__head">
            <h2 id={`evr-${g.id}`}>
              <span id={g.id} className="evr-anchor" />
              {g.title}
            </h2>
            <p className="evr-intro">{g.intro}</p>
            <HeadArt name={PHOTOS[g.id] ?? "party"} />
          </header>
          <ul className="evr-grid">
            {g.items.map((f) => {
              const Icon = ICONS[f.icon] ?? Compass;
              return (
                <li key={f.href}>
                  <Link className="evr-item" href={f.href}>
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
        </Card>
      ))}
    </div>
  );
}
