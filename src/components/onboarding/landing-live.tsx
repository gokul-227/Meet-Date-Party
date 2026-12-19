// Logged-out landing, in the centre column: real events this week in the visitor's city (cookie, Cloudflare
// location headers or the default city), the busiest cities and a sign-up call to action. Server component.
import Link from "next/link";
import { cookies, headers } from "next/headers";
import {
  BriefcaseBusiness,
  CalendarDays,
  Code2,
  Heart,
  Music2,
  Palette,
  Plane,
  Sparkles,
  Trophy,
  Utensils,
} from "lucide-react";
import { suggestCity, liveCities } from "@/lib/city-suggest";
import { loadLandingEvents } from "@/lib/things-to-do-server";
import { thingsToDoHref } from "@/lib/things-to-do";
import { CategoryMiniArt, EmptyEventsArt } from "@/components/artwork/illustrations";
import { MiniEventTile } from "./mini-event";
import "@/app/public-pages.css";

const HOME_CATEGORIES = [
  { label: "Nightlife", href: "/nightlife", icon: Music2, color: "#c026d3" },
  { label: "Concerts", href: "/events?category=concert", icon: Sparkles, color: "#e11d48" },
  { label: "Food & drink", href: "/events?category=food-drink", icon: Utensils, color: "#d97706" },
  { label: "Dating", href: "/dating/discover", icon: Heart, color: "#e4405f" },
  { label: "Startups & AI", href: "/communities?category=STARTUP", icon: BriefcaseBusiness, color: "#0866ff" },
  { label: "Tech & dev", href: "/communities?category=DEVELOPER", icon: Code2, color: "#00a3a3" },
  { label: "Arts & culture", href: "/events?category=art", icon: Palette, color: "#7c3aed" },
  { label: "Sports & outdoors", href: "/events?category=sports", icon: Trophy, color: "#31a24c" },
  { label: "Travel meetups", href: "/communities?category=TRAVEL", icon: Plane, color: "#0284c7" },
] as const;

async function load() {
  const [h, jar] = await Promise.all([headers(), cookies()]);
  const city = await suggestCity({
    headers: h,
    stored: jar.get("mdp_city")?.value ?? null,
  });
  const [all, cities] = await Promise.all([
    loadLandingEvents(city.slug, null),
    liveCities(),
  ]);
  // Prefer events with a photo, keep date order, avoid repeats of the same title.
  const seen = new Set<string>();
  const now = Date.now();
  // Upcoming starts first (long-running markets that began weeks ago read as stale), then ongoing ones.
  const ordered = [
    ...all.filter((e) => +e.startsAt >= now),
    ...all.filter((e) => +e.startsAt < now),
  ];
  const unique = ordered.filter((e) => !seen.has(e.title) && seen.add(e.title));
  const picks = [
    ...unique.filter((e) => e.imageUrl),
    ...unique.filter((e) => !e.imageUrl),
  ]
    .slice(0, 8)
    .sort((a, b) => +a.startsAt - +b.startsAt);
  return { city, all, cities, picks };
}

export async function LandingLive() {
  const data = await load().catch(() => null);
  if (!data)
    return (
      <div className="pub-panel" role="status">
        <h3>Events and cities are unavailable</h3>
        <p>
          We couldn’t load local plans. Try again later or{" "}
          <Link href="/events">browse events</Link>.
        </p>
      </div>
    );
  const { city, all, cities, picks } = data;
  return (
    <section className="pub-live" aria-labelledby="pub-live-h">
      {!picks.length && (
        <div className="pub-panel pub-empty-panel">
          <div className="pub-empty-art"><EmptyEventsArt /></div>
          <div>
            <h2>No events listed in {city.name} this week</h2>
            <p>Try browsing other lively cities or check upcoming listings.</p>
            <Link className="ui-btn ui-btn--primary" href="/cities">Explore other cities</Link>
          </div>
        </div>
      )}
      {picks.length > 0 && (
        <>
          <div className="pub-head">
            <h2 id="pub-live-h">
              <CalendarDays size={20} aria-hidden /> This week in {city.name}
            </h2>
            <Link href={thingsToDoHref(city.slug)}>
              {/* LIVE-009: scope the number (this week), like "next 30 days" on Discover and "all upcoming" on Events. */}
              All {(city.week || all.length).toLocaleString("en-GB")} events
              this week
            </Link>
          </div>
          <div className="pub-events">
            {picks.map((e) => (
              <MiniEventTile
                key={e.slug}
                e={{
                  slug: e.slug,
                  title: e.title,
                  startsAt: e.startsAt.toISOString(),
                  timezone: e.timezone,
                  place: e.venue?.name || e.venueName,
                  imageUrl: e.imageUrl,
                  category: e.category,
                }}
              />
            ))}
          </div>
        </>
      )}

      <section className="pub-panel pub-cats-card" aria-label="Browse by category">
        <div className="pub-subhead">
          <h2>Explore by vibe</h2>
          <Link href="/discover">See everything</Link>
        </div>
        <div className="pub-cat-grid">
          {HOME_CATEGORIES.map((cat, idx) => {
            const Icon = cat.icon;
            return (
              <Link key={cat.href} className="pub-cat-tile" href={cat.href}>
                <div className="pub-cat-tile__bg">
                  <CategoryMiniArt variant={idx} />
                </div>
                <span className="pub-cat-tile__icon" style={{ background: cat.color }}>
                  <Icon size={18} aria-hidden />
                </span>
                <strong>{cat.label}</strong>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="pub-panel pub-cta">
        <p>
          <strong>Going out this week?</strong> Sign up free to save events,
          join city communities and find people to go with.
        </p>
        <Link className="ui-btn ui-btn--primary" href="/login">
          Sign up free
        </Link>
      </div>

      <section className="pub-panel pub-steps" aria-label="How Meet-Date-Party works">
        <h2>How it works</h2>
        <div className="pub-steps__grid">
          <div className="pub-step">
            <span className="pub-step__num pub-step__num--1">1</span>
            <strong>Pick what&apos;s on</strong>
            <small>Browse real concerts, club nights, talks, dinners and meetups in your city.</small>
          </div>
          <div className="pub-step">
            <span className="pub-step__num pub-step__num--2">2</span>
            <strong>Join or invite</strong>
            <small>RSVP to an event, join a local community, or open a Go Together plan.</small>
          </div>
          <div className="pub-step">
            <span className="pub-step__num pub-step__num--3">3</span>
            <strong>Show up together</strong>
            <small>Chat in the group before you head out so you never have to go alone.</small>
          </div>
        </div>
      </section>

      <div className="pub-subhead">
        <h2 id={picks.length ? undefined : "pub-live-h"}>Popular cities</h2>
        <Link href="/cities">All cities</Link>
      </div>
      <nav className="pub-local" aria-label="Popular cities">
        {!cities.length && <p>No cities to show yet.</p>}
        {cities.slice(0, 14).map((c) => (
          <Link key={c.slug} href={thingsToDoHref(c.slug)}>
            <span>{c.name}</span>
            <small>{c.week} events this week</small>
          </Link>
        ))}
      </nav>
    </section>
  );
}
