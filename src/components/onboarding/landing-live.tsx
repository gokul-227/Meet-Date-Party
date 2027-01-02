import { isAllDay, timeNotGiven } from "@/lib/all-day";
// Logged-out landing, in the centre column: real events this week in the visitor's city (cookie, Cloudflare
// location headers or the default city), the busiest cities and a sign-up call to action. Server component.
import Link from "next/link";
import { cookies, headers } from "next/headers";
import {
  BriefcaseBusiness,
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
import { SkylineArt } from "@/components/artwork/scenes";

import { MiniEventTile } from "./mini-event";
import { StartWays } from "./start-ways";
import "@/app/public-pages.css";
import "@/app/landing.css";
import "./start-page.css";

const HOME_CATEGORIES = [
  { label: "Nightlife", href: "/nightlife", icon: Music2, topic: "NIGHTLIFE" },
  {
    label: "Concerts",
    href: "/events?category=concert",
    icon: Sparkles,
    topic: "MUSIC",
  },
  {
    label: "Food & drink",
    href: "/events?category=food-drink",
    icon: Utensils,
    topic: "FOOD",
  },
  { label: "Dating", href: "/dating/discover", icon: Heart, topic: "DATING" },
  {
    label: "Startups & AI",
    href: "/communities?category=STARTUP",
    icon: BriefcaseBusiness,
    topic: "STARTUP",
  },
  {
    label: "Tech & dev",
    href: "/communities?category=DEVELOPER",
    icon: Code2,
    topic: "DEVELOPER",
  },
  {
    label: "Arts & culture",
    href: "/events?category=art",
    icon: Palette,
    topic: "ARTS",
  },
  {
    label: "Sports & outdoors",
    href: "/events?category=sports",
    icon: Trophy,
    topic: "SPORTS",
  },
  {
    label: "Travel meetups",
    href: "/communities?category=TRAVEL",
    icon: Plane,
    topic: "TRAVEL",
  },
] as const;

/** Real events this week for the visitor's city, without repeats. Also used by the Go Together landing. */
export async function load() {
  const [h, jar] = await Promise.all([headers(), cookies()]);
  const city = await suggestCity({
    headers: h,
    stored: jar.get("mdp_city")?.value ?? null,
  });
  const [all, cities] = await Promise.all([
    loadLandingEvents(city.slug, null),
    liveCities(),
  ]);
  const seen = new Set<string>();
  // The ranking chooses which eight to show; the strip reads as a week, so it lists them by date and time.
  const picks = all
    .filter((e) => !seen.has(e.title) && seen.add(e.title))
    .slice(0, 8)
    .sort((x, y) => x.startsAt.getTime() - y.startsAt.getTime());
  return { city, all, cities, picks };
}

type Live = Awaited<ReturnType<typeof load>>;

export function ThisWeek({ city, all, picks }: Live) {
  if (!picks.length)
    return (
      <section className="pub-panel pub-empty-panel">
        <div>
          <h2>No events listed in {city.name} this week</h2>
          <p>
            Be one of the first here: start a plan others can join, or add an
            event or place you know.
          </p>
          <Link
            className="ui-btn ui-btn--primary"
            href={`/go-together/new?city=${encodeURIComponent(city.slug)}`}
          >
            Start a plan in {city.name}
          </Link>{" "}
          <Link className="ui-btn" href="/events/new">
            Add an event
          </Link>{" "}
          <Link className="ui-btn" href="/venues/new">
            Add a place
          </Link>{" "}
          <Link className="ui-btn" href="/cities">
            Explore other cities
          </Link>
        </div>
      </section>
    );
  return (
    <section className="pub-week" aria-labelledby="pub-live-h">
      <div className="pub-subhead">
        <h2 id="pub-live-h">This week in {city.name}</h2>
        <Link href={thingsToDoHref(city.slug)}>
          {/* LIVE-009: scope the number (this week), like "next 30 days" on Discover and "all upcoming" on Events. */}
          All {(city.week || all.length).toLocaleString("en-GB")} events this
          week
        </Link>
      </div>
      <div className="pub-events">
        {picks.map((e) => (
          <MiniEventTile
            key={e.slug}
            e={{
              slug: e.slug,
              title: e.title,
              allDay: isAllDay(e),
              timeNotGiven: timeNotGiven(e),
              startsAt: e.startsAt.toISOString(),
              timezone: e.timezone,
              place: e.venue?.name || e.venueName,
              imageUrl: e.imageUrl,
              category: e.category,
            }}
          />
        ))}
      </div>
    </section>
  );
}

function LiveCities({ cities }: Pick<Live, "cities">) {
  const shown = cities.slice(0, 14);
  // No city has events this week (launch): skip the section rather than show a heading over nothing.
  if (!shown.length) return null;
  return (
    <section className="pub-week" aria-labelledby="pub-cities-h">
      <div className="pub-subhead">
        <h2 id="pub-cities-h">Popular cities</h2>
        <Link href="/cities">All cities</Link>
      </div>
      <nav
        className="pub-local"
        aria-label="Cities with events this week"
        // Two even rows on wide screens instead of one orphan tile.
        style={
          {
            "--cols":
              shown.length > 7
                ? Math.ceil(shown.length / 2)
                : Math.max(shown.length, 4),
          } as React.CSSProperties
        }
      >
        {shown.map((c, i) => (
          <Link key={c.slug} href={thingsToDoHref(c.slug)}>
            <span className="pk-sky">
              <SkylineArt seed={c.slug} tone={i} />
            </span>
            <strong>{c.name}</strong>
            <small>{c.week} events this week</small>
          </Link>
        ))}
      </nav>
    </section>
  );
}

export async function LandingLive() {
  const data = await load().catch(() => null);
  return (
    <div className="pub-live">
      {data ? (
        <ThisWeek {...data} />
      ) : (
        <div className="pub-panel" role="status">
          <h2>Events and cities are unavailable</h2>
          <p>
            We couldn’t load local plans. Try again later or{" "}
            <Link href="/events">browse events</Link>.
          </p>
        </div>
      )}

      <StartWays />
      <p className="sp-join">
        <span>
          <strong>Going out this week?</strong> Save events, join communities and find people to go with.
        </span>
        <Link className="ui-btn ui-btn--primary" rel="nofollow" href="/register">
          Join free
        </Link>
      </p>

      <section
        className="pub-panel pub-cats-card"
        aria-label="Browse by category"
      >
        <div className="pub-subhead">
          <h2>Explore by vibe</h2>
          <Link href="/discover">See everything</Link>
        </div>
        <div className="pub-cat-grid">
          {HOME_CATEGORIES.map(({ icon: Icon, ...cat }) => (
            <Link key={cat.href} className="pub-cat-tile" href={cat.href}>
              <Icon size={20} aria-hidden />
              <strong>{cat.label}</strong>
            </Link>
          ))}
        </div>
      </section>

      {data && <LiveCities cities={data.cities} />}
    </div>
  );
}
