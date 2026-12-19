// Logged-out landing, in the centre column: real events this week in the visitor's city (cookie, Cloudflare
// location headers or the default city), the busiest cities and a sign-up call to action. Server component.
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { suggestCity, liveCities } from "@/lib/city-suggest";
import { loadLandingEvents } from "@/lib/things-to-do-server";
import { thingsToDoHref } from "@/lib/things-to-do";
import { MiniEventTile } from "./mini-event";
import "@/app/public-pages.css";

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
        <div className="pub-panel">
          <h2>No events listed in {city.name} this week</h2>
          <Link href="/cities">Explore other cities</Link>
        </div>
      )}
      {picks.length > 0 && (
        <>
          <div className="pub-head">
            <h2 id="pub-live-h">This week in {city.name}</h2>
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
      <div className="pub-panel pub-cta">
        <p>
          <strong>Going out this week?</strong> Sign up free to save events,
          join city communities and find people to go with.
        </p>
        <Link className="ui-btn ui-btn--primary" href="/login">
          Sign up free
        </Link>
      </div>
      <h2 id={picks.length ? undefined : "pub-live-h"}>Popular cities</h2>
      <nav className="pub-local" aria-label="Popular cities">
        {!cities.length && <p>No cities to show yet.</p>}
        {cities.slice(0, 14).map((c) => (
          <Link key={c.slug} href={thingsToDoHref(c.slug)}>
            {c.name}
            <small>{c.week} this week</small>
          </Link>
        ))}
      </nav>
    </section>
  );
}
