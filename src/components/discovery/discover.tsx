"use client";
// Discover hub (phase 15): /discover (hub for the selected city), /discover/search?q= (tabbed global search),
// /cities (featured cities) and /cities/:slug (hub for one city; readable aliases such as /cities/zurich-ch are
// replaced by the canonical URL the API returns).
import { AuthGate, GateButton, JoinCard } from "@/components/auth-gate";
import { thingsToDoHref } from "@/lib/things-to-do";
import "@/app/discovery-discover.css";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { CalendarDays, Flame, MapPin, Search, Sparkles, Store, UsersRound, UserRound, Mic2, Building2, Globe2 } from "lucide-react";
import { Avatar } from "@/components/avatar";
import type { ModuleProps } from "./router";
import { useCity, writeCity, type CityChoice } from "./shell-widgets";
import { eventTime } from "./ev-common";
import { ErrorBox, label, useApi } from "./soc-ui";
import { RemoteImg } from "@/components/remote-img";
import { CityPrompt } from "./city-prompt";
import { WebPostsBlock } from "@/components/web-posts/web-posts";
import { cityCoverPath, coverAlt, eventCover, wideCover, type ImageCredit } from "@/lib/media/covers";
import { CoverCredit } from "@/components/cover-credit";
import type { EmptyArtName } from "@/components/artwork/empty-art";
import { EmptyState, Skeleton as Skel } from "@/components/ui";

function Empty({ title, children, art = "search" }: { title: string; children?: React.ReactNode; art?: EmptyArtName }) {
  return (
    <div className="ui-card dsc-empty">
      <EmptyState art={art} title={title}>
        {children}
      </EmptyState>
    </div>
  );
}
function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="dsc-skel" role="status" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows * 2 }, (_, i) => (
        <div key={i} className="dsc-skel-card">
          <Skel height={130} style={{ borderRadius: 0 }} />
          <Skel width="45%" height={11} />
          <Skel width="85%" height={15} />
        </div>
      ))}
    </div>
  );
}

type EventItem = {
  id: string;
  slug: string;
  title: string;
  category: string;
  categoryLabel: string;
  startsAt: string;
  endsAt?: string | null;
  timezone: string;
  imageUrl: string;
  isFree: boolean;
  isAdult: boolean;
  venueName: string;
  city: { slug: string; name: string } | null;
  href: string;
  recentRsvps?: number;
  because?: string;
};
type Tile = { slug: string; label: string; count: number; href: string };
type Hub = {
  city: { slug: string; name: string; countryCode: string } | null;
  trending: EventItem[];
  upcoming: EventItem[];
  categories: Tile[];
  venueCategories: Tile[];
  communityCount: number;
  totalUpcoming: number;
};
type Recs = { basedOn: { slug: string; label: string }[]; items: EventItem[]; reason?: string };
type Named = { id: string; slug: string; name: string; href: string; city?: { slug: string; name: string } | null };
type SearchResults = {
  q: string;
  total: number;
  peopleRequiresSignIn?: boolean;
  results: {
    events?: EventItem[];
    venues?: (Named & { categoryLabel: string; address: string; adultOnly: boolean })[];
    communities?: (Named & { category: string; memberCount: number })[];
    people?: { id: string; name: string; username: string; avatarId: string | null; headline: string; city: { name: string } | null; isCreator: boolean; href: string | null }[];
    organizers?: (Named & { verified: boolean; eventCount: number })[];
    artists?: (Named & { genres: string[] })[];
    cities?: (Named & { countryCode: string; eventCount: number; venueCount: number })[];
  };
};

const ADULT_KEY = "mdp_adult_optin";
function useAdult(signedIn: boolean) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // Session-only opt-in, read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(signedIn && sessionStorage.getItem(ADULT_KEY) === "1");
  }, [signedIn]);
  const set = (v: boolean) => {
    sessionStorage.setItem(ADULT_KEY, v ? "1" : "0");
    setOn(v);
  };
  return [on, set] as const;
}

const count = (n: number, one: string, many = one + "s") => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const fmt = (d: string, tz: string, endsAt?: string | null) => {
  try {
    return `${new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: tz }).format(new Date(d))} · ${eventTime({ startsAt: d, endsAt: endsAt ?? null, timezone: tz })}`;
  } catch {
    return new Intl.DateTimeFormat("en-GB", { hourCycle: "h23", timeZone: tz }).format(new Date(d));
  }
};

function EventTile({ e }: { e: EventItem }) {
  return (
    <Link className="mdp-tile dsc-tile" href={e.href}>
      <div className="mdp-tile-media">
        <RemoteImg src={eventCover(e).src} width={640} height={360} sizes="(max-width: 600px) 100vw, 360px" />
      </div>
      <div className="mdp-tile-body">
        <span className="mdp-kicker">{fmt(e.startsAt, e.timezone, e.endsAt)}</span>
        <strong>{e.title}</strong>
        <span className="mdp-muted">
          {[e.venueName, e.city?.name].filter(Boolean).join(" · ")}
        </span>
        <span className="dsc-badges">
          <span className="mdp-badge">{e.categoryLabel}</span>
          {e.isFree && <span className="mdp-badge">Free</span>}
          {e.isAdult && <span className="mdp-badge mdp-adult">18+</span>}
          {!!e.recentRsvps && (
            <span className="mdp-badge">
              <Flame size={12} aria-hidden /> {e.recentRsvps} new RSVP{e.recentRsvps === 1 ? "" : "s"} this week
            </span>
          )}
          {e.because && <span className="mdp-badge">Because you like {e.because}</span>}
        </span>
      </div>
    </Link>
  );
}

function SearchBox({ initial, citySlug }: { initial: string; citySlug?: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const id = useId();
  return (
    <form
      className="dsc-search"
      role="search"
      aria-label="Events, places and people"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (v.trim().length < 2) return;
        router.push(`/discover/search?q=${encodeURIComponent(v.trim())}${citySlug ? `&city=${citySlug}` : ""}`);
      }}
    >
      <label htmlFor={id} className="dsc-sr">
        Search events, venues, communities, people, organizers, artists and cities
      </label>
      <Search size={18} aria-hidden />
      <input id={id} value={v} onChange={(e) => setV(e.target.value)} placeholder="Events, places, people" minLength={2} maxLength={80} />
      <button className="mdp-btn mdp-primary" disabled={v.trim().length < 2} title={v.trim().length < 2 ? "Type at least 2 characters" : undefined}>
        Search
      </button>
    </form>
  );
}

function AdultToggle({ me, on, set }: { me: ModuleProps["me"]; on: boolean; set: (v: boolean) => void }) {
  if (!me) return <span className="mdp-muted dsc-adult-note">18+ listings are hidden. Sign in to choose to see them.</span>;
  return (
    <label className="dsc-adult-toggle">
      <input name="adult" type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /> Show 18+ listings (I am 18 or older)
    </label>
  );
}

// Top categories first (busiest), "Other" last, empty ones hidden; the long tail sits behind a toggle.
const TOP_CATEGORIES = 8;
function CategoryBrowser({ categories }: { categories: Hub["categories"] }) {
  const [all, setAll] = useState(false);
  const listId = useId();
  const live = categories
    .filter((c) => c.count > 0)
    .sort((a, b) => Number(a.slug === "other") - Number(b.slug === "other") || b.count - a.count);
  if (!live.length) return <Empty art="calendar" title="No upcoming events in the next 30 days">Try another city, or check back after the next import.</Empty>;
  const shown = all ? live : live.slice(0, TOP_CATEGORIES);
  const max = live.reduce((m, c) => Math.max(m, c.count), 1);
  return (
    <>
      <ul className="dsc-cats" id={listId}>
        {shown.map((c) => (
          <li key={c.slug}>
            <Link href={c.href} className="dsc-catrow">
              <strong>{c.label}</strong>
              <span className="dsc-catrow__n">{c.count.toLocaleString("en-GB")}</span>
              <i aria-hidden className="dsc-catrow__bar" style={{ inlineSize: `${Math.max(4, Math.round((c.count / max) * 100))}%` }} />
            </Link>
          </li>
        ))}
      </ul>
      {live.length > TOP_CATEGORIES && (
        <button type="button" className="mdp-btn dsc-cats-more" aria-expanded={all} aria-controls={listId} onClick={() => setAll(!all)}>
          {all ? "Show fewer categories" : `Show all ${live.length} categories`}
        </button>
      )}
    </>
  );
}

/** @param embedded inside a city page, which already has its own banner and title */
function HubView({ me, city, embedded = false }: { me: ModuleProps["me"]; city: { slug: string; name: string } | null; embedded?: boolean }) {
  const [adult, setAdult] = useAdult(!!me);
  const qs = `${city ? `city=${city.slug}` : ""}${adult ? "&adult=1" : ""}`;
  const hub = useApi<Hub>(`discover?${qs}`);
  const recs = useApi<Recs>(me ? `recommendations?${qs}` : null);
  const d = hub.data;
  return (
    <div className="dsc">
      {embedded ? (
        <section className="dsc-pagehead" aria-label={`Search in ${city?.name}`}>
          <SearchBox initial="" citySlug={city?.slug} />
          <AdultToggle me={me} on={adult} set={setAdult} />
        </section>
      ) : (
      <header className="dsc-hero">
        <div className="dsc-hero__copy">
          <h1>{city ? `What's on in ${city.name}` : "Discover events and places"}</h1>
          <p className="mdp-muted">{city ? "Find events, venues and communities in this city." : "Search across cities or choose one below."}</p>
        </div>
        <SearchBox initial="" citySlug={city?.slug} />
        <AdultToggle me={me} on={adult} set={setAdult} />
      </header>
      )}
      {!city && <CityPrompt path="/discover">See what&apos;s on near you, or browse everything below.</CityPrompt>}

      <ErrorBox error={hub.error} onRetry={hub.reload} />
      {hub.loading && <Skeleton rows={3} />}

      {d && (
        <>
          {d.trending.length > 0 && (
          <section aria-labelledby="dsc-trend">
            <div className="dsc-head">
              <h2 id="dsc-trend">
                <Flame size={20} aria-hidden /> Trending {city ? `in ${city.name}` : ""}
              </h2>
              <Link href={city ? `/events?city=${city.slug}` : "/events"}>See all events</Link>
            </div>
              <div className="mdp-grid">
                {d.trending.map((e) => (
                  <EventTile key={e.id} e={e} />
                ))}
              </div>
          </section>
          )}

          {d.upcoming.length > 0 && (
            <section aria-labelledby="dsc-soon">
              <div className="dsc-head">
                <h2 id="dsc-soon">
                  <CalendarDays size={20} aria-hidden /> Coming up soon
                </h2>
              </div>
              <div className="mdp-grid">
                {d.upcoming.map((e) => (
                  <EventTile key={e.id} e={e} />
                ))}
              </div>
            </section>
          )}
          {d.trending.length === 0 && d.upcoming.length === 0 && (
            <Empty art="calendar" title="No events listed in the next 30 days">
              {city && (
                <p>
                  Have a plan of your own? <Link href={`/go-together/new?city=${encodeURIComponent(city.slug)}`}>Start an outing</Link> in {city.name}.
                </p>
              )}
              <Link className="mdp-btn" href="/cities">Browse other cities</Link>{" "}
              <AuthGate action="create" title="Sign up to submit an event" payload={{ kind: "nav", href: "/events/new" }}>
                <Link className="mdp-btn" href="/events/new">Submit an event</Link>
              </AuthGate>
            </Empty>
          )}

          {d.totalUpcoming > 0 && (
          <section aria-labelledby="dsc-cats">
            <div className="dsc-head">
              <h2 id="dsc-cats">Browse by category</h2>
              <span className="mdp-muted">
                {d.totalUpcoming.toLocaleString("en-GB")} events · next 30 days{city ? ` in ${city.name}` : ""}
              </span>
            </div>
            <CategoryBrowser categories={d.categories} />
          </section>
          )}

          {me && (
            <section aria-labelledby="dsc-recs">
              <div className="dsc-head">
                <h2 id="dsc-recs">
                  <Sparkles size={20} aria-hidden /> Recommended for you
                </h2>
                {recs.data?.basedOn.length ? <span className="mdp-muted">Based on {recs.data.basedOn.map((b) => b.label).join(", ")}</span> : null}
              </div>
              <ErrorBox error={recs.error} onRetry={recs.reload} />
              {recs.loading && <Skeleton rows={1} />}
              {recs.data && recs.data.items.length > 0 && (
                <div className="mdp-grid">
                  {recs.data.items.map((e) => (
                    <EventTile key={e.id} e={e} />
                  ))}
                </div>
              )}
              {recs.data && recs.data.items.length === 0 && (
                <Empty art="saved" title={recs.data.reason === "no-signals" ? "Save or RSVP to events to get recommendations" : "No new matches right now"}>
                  Recommendations use the categories of events you saved or RSVPed to.
                </Empty>
              )}
            </section>
          )}

          {/* Outside posts: on a city page those that name the city, on the main hub the newest of all. */}
          <WebPostsBlock signedIn={!!me} city={embedded ? city?.slug : null} cityName={embedded ? city?.name : undefined} limit={4} />

          <section aria-labelledby="dsc-places" className="dsc-split">
            <div className="mdp-card">
              <h2 id="dsc-places">
                <Store size={20} aria-hidden /> Places
              </h2>
              {d.venueCategories.length ? (
                <div className="mdp-chips">
                  {d.venueCategories.map((v) => (
                    <Link key={v.slug} className="mdp-chip" href={v.href}>
                      {v.label} · {v.count}
                    </Link>
                  ))}
                </div>
              ) : city ? (
                <>
                  <p className="mdp-muted">No places listed in {city.name} yet.</p>
                  <AuthGate action="create" title="Sign up to add a place" payload={{ kind: "nav", href: "/venues/new" }}>
                    <Link className="mdp-btn" href="/venues/new">Add a place</Link>
                  </AuthGate>
                </>
              ) : (
                <p className="mdp-muted">Choose a city to browse places.</p>
              )}
            </div>
            <div className="mdp-card">
              <h2>
                <UsersRound size={20} aria-hidden /> Communities
              </h2>
              <p className="mdp-muted">{count(d.communityCount, "public community", "public communities")}{city ? ` in ${city.name}` : ""}.</p>
              <Link className="mdp-btn" href="/communities">
                Explore communities
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

const TABS = [
  ["all", "All", Search],
  ["events", "Events", CalendarDays],
  ["venues", "Places", Store],
  ["communities", "Communities", UsersRound],
  ["people", "People", UserRound],
  ["organizers", "Organizers", Building2],
  ["artists", "Artists", Mic2],
  ["cities", "Cities", Globe2],
] as const;
type TabKey = (typeof TABS)[number][0];

function SearchView({ me }: { me: ModuleProps["me"] }) {
  const params = useSearchParams();
  const router = useRouter();
  const query = params.get("q") ?? "";
  const tab = (TABS.find(([k]) => k === params.get("type"))?.[0] ?? "all") as TabKey;
  const citySlug = params.get("city") ?? undefined;
  const [adult, setAdult] = useAdult(!!me);
  const path =
    query.trim().length >= 2
      ? `search?q=${encodeURIComponent(query)}&type=${tab}${citySlug ? `&city=${citySlug}` : ""}${adult ? "&adult=1" : ""}`
      : null;
  const res = useApi<SearchResults>(path);
  const go = (t: TabKey) => {
    const p = new URLSearchParams(params.toString());
    if (t === "all") p.delete("type");
    else p.set("type", t);
    router.replace(`/discover/search?${p.toString()}`);
  };
  const r = res.data?.results;
  const section = (key: Exclude<TabKey, "all">, title: string, body: React.ReactNode, count: number) =>
    // "All" lists only what was found; a single tab says when it has nothing.
    (tab === key || (tab === "all" && count > 0)) && (
      <section key={key} aria-labelledby={`dsc-r-${key}`} className="dsc-results">
        <div className="dsc-head">
          <h2 id={`dsc-r-${key}`}>{title}</h2>
          {tab === "all" && count > 0 && (
            <button type="button" className="mdp-btn" onClick={() => go(key)}>
              See all {title.toLowerCase()}
            </button>
          )}
        </div>
        {count ? body : <p className="mdp-muted">No {title.toLowerCase()} match “{query}”.</p>}
      </section>
    );
  return (
    <div className="dsc">
      <header className="dsc-pagehead">
        <h1>Search</h1>
        <AdultToggle me={me} on={adult} set={setAdult} />
      </header>
      <SearchBox key={query} initial={query} citySlug={citySlug} />
      <div className="dsc-tabs" role="tablist" aria-label="Result types">
        {TABS.map(([k, name, Icon]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} className={"mdp-chip" + (tab === k ? " mdp-on" : "")} onClick={() => go(k)}>
            <Icon size={14} aria-hidden /> {name}
          </button>
        ))}
      </div>
      {!path && <Empty title="Type at least 2 characters to search">Search covers public events, places, communities, organizers, artists, cities and people who chose to be discoverable.</Empty>}
      <ErrorBox error={res.error} onRetry={res.reload} />
      {res.loading && <Skeleton rows={3} />}
      {res.data && r && (
        <div role="tabpanel" aria-label={`${TABS.find(([k]) => k === tab)![1]} results`}>
          {res.data.total === 0 && <Empty title={`No results for “${res.data.q}”`}>Try another spelling or a broader term. New listings arrive through submissions and imports.</Empty>}
          {res.data.total > 0 && (
            <>
              {section(
                "events",
                "Events",
                <div className="mdp-grid">
                  {r.events?.map((e) => (
                    <EventTile key={e.id} e={e} />
                  ))}
                </div>,
                r.events?.length ?? 0,
              )}
              {section(
                "venues",
                "Places",
                <ul className="dsc-list">
                  {r.venues?.map((v) => (
                    <li key={v.id}>
                      <Link href={v.href}>
                        <Store size={18} aria-hidden />
                        <span>
                          <strong>{v.name}</strong> {v.adultOnly && <span className="mdp-badge mdp-adult">18+</span>}
                          <small>{[v.categoryLabel, v.address, v.city?.name].filter(Boolean).join(" · ")}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>,
                r.venues?.length ?? 0,
              )}
              {section(
                "communities",
                "Communities",
                <ul className="dsc-list">
                  {r.communities?.map((c) => (
                    <li key={c.id}>
                      <Link href={c.href}>
                        <UsersRound size={18} aria-hidden />
                        <span>
                          <strong>{c.name}</strong>
                          <small>{[label(c.category), count(c.memberCount, "member"), c.city?.name].filter(Boolean).join(" · ")}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>,
                r.communities?.length ?? 0,
              )}
              {section(
                "people",
                "People",
                res.data.peopleRequiresSignIn ? (
                  <p className="mdp-muted">
                    <GateButton action="search-people" className="gate-link">Sign up</GateButton> to search people.
                  </p>
                ) : (
                  <ul className="dsc-list">
                    {r.people?.map((p) => {
                      const row = (
                        <>
                          <Avatar user={p} />
                          <span>
                            <strong>{p.name}</strong> {p.isCreator && <span className="mdp-badge">Creator</span>}
                            <small>{["@" + p.username, p.headline, p.city?.name].filter(Boolean).join(" · ")}</small>
                          </span>
                        </>
                      );
                      return <li key={p.id}>{p.href ? <Link href={p.href}>{row}</Link> : <div className="dsc-list__row">{row}</div>}</li>;
                    })}
                  </ul>
                ),
                res.data.peopleRequiresSignIn ? 1 : (r.people?.length ?? 0),
              )}
              {section(
                "organizers",
                "Organizers",
                <ul className="dsc-list">
                  {r.organizers?.map((o) => (
                    <li key={o.id}>
                      <Link href={o.href}>
                        <Building2 size={18} aria-hidden />
                        <span>
                          <strong>{o.name}</strong> {o.verified && <span className="mdp-badge">Verified</span>}
                          <small>{[`${o.eventCount} events`, o.city?.name].filter(Boolean).join(" · ")}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>,
                r.organizers?.length ?? 0,
              )}
              {section(
                "artists",
                "Artists",
                <ul className="dsc-list">
                  {r.artists?.map((a) => (
                    <li key={a.id}>
                      <Link href={a.href}>
                        <Mic2 size={18} aria-hidden />
                        <span>
                          <strong>{a.name}</strong>
                          <small>{a.genres.slice(0, 4).join(", ")}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>,
                r.artists?.length ?? 0,
              )}
              {section(
                "cities",
                "Cities",
                <ul className="dsc-list">
                  {r.cities?.map((c) => (
                    <li key={c.id}>
                      <Link href={c.href}>
                        <MapPin size={18} aria-hidden />
                        <span>
                          <strong>{c.name}</strong>
                          <small>
                            {c.countryCode} · {count(c.eventCount, "event")} · {count(c.venueCount, "place")}
                          </small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>,
                r.cities?.length ?? 0,
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

type CityDetail = CityChoice & { imageUrl?: string; imageCredit?: ImageCredit | null; country: { name: string }; redirectTo: string | null; _count: { venues: number; events: number; communities: number } };

function CityView({ me, slug }: { me: ModuleProps["me"]; slug: string }) {
  const router = useRouter();
  const c = useApi<CityDetail>(`cities/${encodeURIComponent(slug)}`);
  const mine = useCity()?.slug === slug;
  const redirect = c.data?.redirectTo;
  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);
  if (c.error) return <ErrorBox error={c.error === "City not found." ? "We could not find that city. Search for it with the city button." : c.error} onRetry={c.reload} />;
  if (!c.data || redirect) return <Skeleton rows={3} />;
  const city = c.data;
  const photo = city.imageUrl && city.imageCredit ? city.imageUrl : "";
  const hero = { src: photo || cityCoverPath(city.slug), ai: !photo };
  return (
    <div className="dsc">
      <header className="dsc-city-hero">
        <RemoteImg className="dsc-city-hero__img" src={wideCover(hero.src)} alt={coverAlt(hero, city.name)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
        <CoverCredit ai={hero.ai} credit={city.imageCredit} />
        <div>
          <span className="mdp-kicker">{city.country.name}</span>
          <h1 className="dsc-city-hero__name">{city.name}</h1>
        </div>
      </header>
      <div className="dsc-city-bar">
        <span>
          <MapPin size={16} aria-hidden />
          <span>
            {city.name}, {city.country.name} · {count(city._count.events, "event")} · {count(city._count.venues, "place")} · {count(city._count.communities, "community", "communities")}{" · "}
            <Link href={thingsToDoHref(city.slug)}>Things to do this week</Link>
          </span>
        </span>
        {mine ? (
          <span className="mdp-badge">Your city</span>
        ) : (
        <button
          type="button"
          className="mdp-btn"
          onClick={() => writeCity({ slug: city.slug, name: city.name, countryCode: city.countryCode, lat: city.lat, lng: city.lng, timezone: city.timezone })}
        >
          Make this my city
        </button>
        )}
      </div>
      {!me && <JoinCard signedIn={false} />}
      <HubView embedded me={me} city={{ slug: city.slug, name: city.name }} />
    </div>
  );
}

/** /discover/web: every outside post, with topic chips. Not indexed (lib/seo.ts). */
function WebView({ me }: { me: ModuleProps["me"] }) {
  const params = useSearchParams();
  const city = params.get("city");
  const topic = params.get("topic");
  return (
    <div className="dsc">
      <WebPostsBlock full headingLevel={1} signedIn={!!me} city={city} topic={topic} limit={20} />
    </div>
  );
}

function CitiesIndex() {
  const list = useApi<CityChoice[]>("cities?limit=48");
  return (
    <div className="dsc">
      <header className="dsc-pagehead">
        <span className="mdp-kicker">Explore</span>
        <h1>Cities</h1>
        <p className="mdp-muted">Pick a city to see its events, places and communities.</p>
      </header>
      <ErrorBox error={list.error} onRetry={list.reload} />
      {list.loading && <Skeleton rows={2} />}
      {list.data && list.data.length === 0 && <Empty art="place" title="No featured cities yet">Cities are imported by administrators from GeoNames. You can still search for any city.</Empty>}
      {list.data && list.data.length > 0 && (
        <div className="dsc-tiles">
          {list.data.map((c) => (
            <Link key={c.slug} className="dsc-cat dsc-city" href={`/cities/${c.slug}`}>
              <i aria-hidden className="dsc-city__img">
                <RemoteImg src={(c as CityChoice & { imageUrl?: string }).imageUrl || cityCoverPath(c.slug)} width={96} height={96} sizes="96px" />
              </i>
              <strong>{c.name}</strong>
              <span>{c.countryCode}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function DiscoverModule({ segments, me }: ModuleProps) {
  const selected = useCity();
  const [head, a] = segments;
  if (head === "cities") return a ? <CityView key={a} me={me} slug={a} /> : <CitiesIndex />;
  if (head === "discover" && a === "search") return <SearchView me={me} />;
  if (head === "discover" && a === "web") return <WebView me={me} />;
  return <HubView me={me} city={selected ? { slug: selected.slug, name: selected.name } : null} />;
}
