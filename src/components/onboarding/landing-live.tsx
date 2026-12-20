// Logged-out landing, in the centre column: real events this week in the visitor's city (cookie, Cloudflare
// location headers or the default city), the busiest cities and a sign-up call to action. Server component.
import Link from "next/link";
import { cookies, headers } from "next/headers";
import {
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  Code2,
  Compass,
  Heart,
  Music2,
  Palette,
  Plane,
  Sparkles,
  Trophy,
  UsersRound,
  Utensils,
} from "lucide-react";
import { suggestCity, liveCities } from "@/lib/city-suggest";
import { loadLandingEvents } from "@/lib/things-to-do-server";
import { thingsToDoHref } from "@/lib/things-to-do";
import { DatingDuoArt, SkylineArt, TopicArt } from "@/components/artwork/scenes";
import { EmptyEventsArt } from "@/components/artwork/illustrations";
import { MiniEventTile } from "./mini-event";
import "@/app/public-pages.css";
import "@/app/landing.css";

const HOME_CATEGORIES = [
  { label: "Nightlife", href: "/nightlife", icon: Music2, topic: "NIGHTLIFE" },
  { label: "Concerts", href: "/events?category=concert", icon: Sparkles, topic: "MUSIC" },
  { label: "Food & drink", href: "/events?category=food-drink", icon: Utensils, topic: "FOOD" },
  { label: "Dating", href: "/dating/discover", icon: Heart, topic: "DATING" },
  { label: "Startups & AI", href: "/communities?category=STARTUP", icon: BriefcaseBusiness, topic: "STARTUP" },
  { label: "Tech & dev", href: "/communities?category=DEVELOPER", icon: Code2, topic: "DEVELOPER" },
  { label: "Arts & culture", href: "/events?category=art", icon: Palette, topic: "ARTS" },
  { label: "Sports & outdoors", href: "/events?category=sports", icon: Trophy, topic: "SPORTS" },
  { label: "Travel meetups", href: "/communities?category=TRAVEL", icon: Plane, topic: "TRAVEL" },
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

const PERKS = [
  [CalendarDays, "#0756d6", "Save events and get reminders"],
  [UsersRound, "#15803d", "Join city communities and chats"],
  [Music2, "#86198f", "Find nightlife, bars and clubs"],
  [Compass, "#c2410c", "Make a plan and invite others"],
] as const;

const STEPS = [
  ["Pick what's on", "Browse real concerts, club nights, talks, dinners and meetups in your city."],
  ["Join or invite", "RSVP to an event, join a local community, or open a Go Together plan."],
  ["Show up together", "Chat in the group before you head out so you never have to go alone."],
] as const;

type Live = Awaited<ReturnType<typeof load>>;

export function ThisWeek({ city, all, picks }: Live) {
  if (!picks.length)
    return (
      <section className="pub-panel pub-empty-panel">
        <div className="pub-empty-art"><EmptyEventsArt /></div>
        <div>
          <h2>No events listed in {city.name} this week</h2>
          <p>Try browsing other lively cities or check upcoming listings.</p>
          <Link className="ui-btn ui-btn--primary" href="/cities">Explore other cities</Link>
        </div>
      </section>
    );
  return (
    <section className="pub-week" aria-labelledby="pub-live-h">
      <div className="pub-subhead">
        <h2 id="pub-live-h">This week in {city.name}</h2>
        <Link href={thingsToDoHref(city.slug)}>
          {/* LIVE-009: scope the number (this week), like "next 30 days" on Discover and "all upcoming" on Events. */}
          All {(city.week || all.length).toLocaleString("en-GB")} events this week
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
    </section>
  );
}

function LiveCities({ cities }: Pick<Live, "cities">) {
  const shown = cities.slice(0, 14);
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
        style={{ "--cols": shown.length > 7 ? Math.ceil(shown.length / 2) : Math.max(shown.length, 4) } as React.CSSProperties}
      >
        {!shown.length && <p>No cities to show yet.</p>}
        {shown.map((c, i) => (
          <Link key={c.slug} href={thingsToDoHref(c.slug)}>
            <span className="pk-sky"><SkylineArt seed={c.slug} tone={i} /></span>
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

      <div className="pub-row">
        <section className="pub-panel pub-cats-card" aria-label="Browse by category">
          <div className="pub-subhead">
            <h2>Explore by vibe</h2>
            <Link href="/discover">See everything</Link>
          </div>
          <div className="pub-cat-grid">
            {HOME_CATEGORIES.map(({ icon: Icon, ...cat }) => (
              <Link key={cat.href} className="pub-cat-tile" href={cat.href}>
                <span className="pub-cat-tile__bg">
                  <TopicArt topic={cat.topic} />
                </span>
                <Icon size={20} aria-hidden />
                <strong>{cat.label}</strong>
              </Link>
            ))}
          </div>
        </section>
        <section className="pub-panel pub-perks" aria-labelledby="pub-perks-h">
          <h2 id="pub-perks-h">What you can do for free</h2>
          <ul>
            {PERKS.map(([Icon, color, label]) => (
              <li key={label}>
                <span style={{ background: color }}><Icon size={20} aria-hidden /></span>
                {label}
              </li>
            ))}
          </ul>
          <div className="pub-cta">
            <p>
              <strong>Going out this week?</strong> Sign up free to save events,
              join city communities and find people to go with.
            </p>
            <Link className="ui-btn ui-btn--primary ui-btn--lg" href="/register">
              Join free
            </Link>
          </div>
        </section>
      </div>

      {data && <LiveCities cities={data.cities} />}

      <div className="pub-row">
        <section className="pub-panel pub-steps" aria-labelledby="pub-steps-h">
          <h2 id="pub-steps-h">How it works</h2>
          <ol className="pub-steps__grid">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="pub-step">
                <span className={`pub-step__num pub-step__num--${i + 1}`} aria-hidden="true">{i + 1}</span>
                <strong>{title}</strong>
                <small>{text}</small>
              </li>
            ))}
          </ol>
        </section>
        <Link className="pub-promo" href="/dating">
          <DatingDuoArt />
          <span className="pub-promo__copy">
            <strong>Meet someone who likes the same things</strong>
            <span>Explore dating <ChevronRight size={16} aria-hidden /></span>
          </span>
        </Link>
      </div>
    </div>
  );
}
