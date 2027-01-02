"use client";
// Discover hub (phase 15): /discover (hub for the selected city), /discover/search?q= (tabbed global search),
// /cities (featured cities) and /cities/:slug (hub for one city; readable aliases such as /cities/zurich-ch are
// replaced by the canonical URL the API returns).
import { AuthGate, GateButton, JoinCard } from "@/components/auth-gate";
import { thingsToDoHref } from "@/lib/things-to-do";
import "@/app/discovery-discover.css";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import "@/app/place-journey.css";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { CalendarDays, Flame, MapPin, Search, Store, UsersRound, UserRound, Mic2, Building2, Globe2 } from "lucide-react";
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

/** An event as a picture; the reason it is suggested sits on it. */
function EventTile({ e }: { e: EventItem }) {
  return (
    <Link className="goj-plan" href={e.href}>
      <RemoteImg src={eventCover(e).src} fill sizes="(max-width: 600px) 100vw, 360px" />
      {e.because ? <em>You like {e.because}</em> : e.isAdult ? <em>18+</em> : e.isFree ? <em>Free</em> : null}
      <time dateTime={e.startsAt} suppressHydrationWarning>
        {fmt(e.startsAt, e.timezone, e.endsAt)}
      </time>
      <strong>{e.title}</strong>
      <span>{[e.venueName, e.city?.name].filter(Boolean).join(", ")}</span>
      {!!e.recentRsvps && (
        <span className="vn-rate">
          <Flame size={16} aria-hidden /> {e.recentRsvps} joined this week
        </span>
      )}
    </Link>
  );
}

function Rail({ id, title, more, items }: { id: string; title: string; more?: { href: string; label: string }; items: EventItem[] }) {
  return (
    <section className="hm-row" aria-labelledby={id}>
      <div className="hm-row__head">
        <h2 id={id}>{title}</h2>
        {more && <Link href={more.href}>{more.label}</Link>}
      </div>
      <ul className="hm-rail">
        {items.map((e) => (
          <li key={e.id}>
            <EventTile e={e} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SearchBox({ initial, citySlug }: { initial: string; citySlug?: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const id = useId();
  return (
    <form
      className="evj-search"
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
      <Search size={22} aria-hidden />
      <input id={id} type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder="Events, places, people" minLength={2} maxLength={80} />
      <button type="submit" disabled={v.trim().length < 2} title={v.trim().length < 2 ? "Type at least 2 characters" : undefined}>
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

/** Kinds of events with something coming up, busiest first and "Other" last. */
function CategoryRow({ categories }: { categories: Hub["categories"] }) {
  const live = categories.filter((c) => c.count > 0).sort((a, b) => Number(a.slug === "other") - Number(b.slug === "other") || b.count - a.count);
  if (!live.length) return null;
  return (
    <nav className="evj-row evj-types" id="dsc-cats" aria-label="Kinds of events">
      {live.map((c, i) => (
        <Link key={c.slug} href={c.href} data-hue={i % 6}>
          {c.label} <small>{c.count.toLocaleString("en-GB")}</small>
        </Link>
      ))}
    </nav>
  );
}

/** @param embedded inside a city page, which already has its own banner and title */
function HubView({ me, city, embedded = false }: { me: ModuleProps["me"]; city: { slug: string; name: string } | null; embedded?: boolean }) {
  const [adult, setAdult] = useAdult(!!me);
  const qs = `${city ? `city=${city.slug}` : ""}${adult ? "&adult=1" : ""}`;
  const hub = useApi<Hub>(`discover?${qs}`);
  const recs = useApi<Recs>(me ? `recommendations?${qs}` : null);
  const d = hub.data;
  const lead = d?.trending[0] ?? d?.upcoming[0];
  const seen = new Set(lead ? [lead.id] : []);
  const fresh = (list: EventItem[]) => list.filter((e) => !seen.has(e.id) && seen.add(e.id));
  const trending = fresh(d?.trending ?? []);
  const upcoming = fresh(d?.upcoming ?? []);
  return (
    <div className="dsc plc">
      {embedded ? (
        <SearchBox initial="" citySlug={city?.slug} />
      ) : (
        <header className="dsc-hero">
          <div className="evj-head">
            <h1>{city ? `What's on in ${city.name}` : "Discover events and places"}</h1>
          </div>
          <SearchBox initial="" citySlug={city?.slug} />
        </header>
      )}
      {!city && <CityPrompt path="/discover">See what&apos;s on near you, or browse everything below.</CityPrompt>}

      <ErrorBox error={hub.error} onRetry={hub.reload} />
      {hub.loading && <Skeleton rows={3} />}

      {d && (
        <>
          <CategoryRow categories={d.categories} />
          {lead && (
            <Link className="evj-lead" href={lead.href}>
              <RemoteImg src={wideCover(eventCover(lead).src)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload={!embedded} />
              <em>{d.trending.length ? "Most joined" : "Next up"}</em>
              <time dateTime={lead.startsAt} suppressHydrationWarning>
                {fmt(lead.startsAt, lead.timezone, lead.endsAt)}
              </time>
              <strong>{lead.title}</strong>
              <span>{[lead.venueName, lead.city?.name].filter(Boolean).join(", ")}</span>
              <b>See the event</b>
            </Link>
          )}
          {trending.length > 0 && <Rail id="dsc-trend" title={city ? `Popular in ${city.name}` : "Popular now"} more={{ href: city ? `/events?city=${city.slug}` : "/events", label: "See all" }} items={trending} />}
          {upcoming.length > 0 && <Rail id="dsc-soon" title="Coming up" more={trending.length ? undefined : { href: city ? `/events?city=${city.slug}` : "/events", label: "See all" }} items={upcoming} />}
          {!lead && (
            <section className="goj-first">
              <h2>No events listed in the next 30 days</h2>
              <p>Make the first plan, or look at another city.</p>
              <div className="mdp-actions">
                {city && (
                  <Link className="mdp-btn mdp-primary" href={`/go-together/new?city=${encodeURIComponent(city.slug)}`}>
                    Start an outing
                  </Link>
                )}
                <AuthGate action="create" title="Sign up to submit an event" payload={{ kind: "nav", href: "/events/new" }}>
                  <Link className="mdp-btn mdp-primary" href="/events/new">
                    Submit an event
                  </Link>
                </AuthGate>
                <Link className="mdp-btn mdp-primary" href="/cities">
                  Other cities
                </Link>
              </div>
            </section>
          )}
          <ErrorBox error={recs.error} onRetry={recs.reload} />
          {me && !!recs.data?.items.length && <Rail id="dsc-recs" title="Picked for you" items={recs.data.items} />}
          {/* Outside posts: on a city page those that name the city, on the main hub the newest of all. */}
          <WebPostsBlock signedIn={!!me} city={embedded ? city?.slug : null} cityName={embedded ? city?.name : undefined} limit={4} />
          <section className="hm-row" aria-labelledby="dsc-places">
            <div className="hm-row__head">
              <h2 id="dsc-places">Places</h2>
              {city && d.venueCategories.length > 0 && <Link href={`/venues?city=${city.slug}`}>See the map</Link>}
            </div>
            {d.venueCategories.length ? (
              <nav className="evj-row evj-types" aria-label="Kinds of places">
                {d.venueCategories.map((v, i) => (
                  <Link key={v.slug} href={v.href} data-hue={(i + 1) % 6}>
                    {v.label} <small>{v.count}</small>
                  </Link>
                ))}
              </nav>
            ) : (
              <p className="pro-none">
                {city ? (
                  <>
                    None listed yet.{" "}
                    <AuthGate action="create" title="Sign up to add a place" payload={{ kind: "nav", href: "/venues/new" }}>
                      <Link href="/venues/new">Add the first one</Link>
                    </AuthGate>
                  </>
                ) : (
                  "Choose a city to browse places."
                )}
              </p>
            )}
          </section>
          <div className="hm-ask">
            <p>
              <strong>Find your people</strong> {d.communityCount > 0 ? `${count(d.communityCount, "community", "communities")}${city ? ` in ${city.name}` : ""}.` : "Join a group, or start one."}
            </p>
            <Link className="mdp-btn mdp-primary" href="/communities">
              See communities
            </Link>
          </div>
          <AdultToggle me={me} on={adult} set={setAdult} />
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
    <div className="dsc plc">
      <header className="evj-head">
        <h1>{query ? `“${query}”` : "Search"}</h1>
      </header>
      <SearchBox key={query} initial={query} citySlug={citySlug} />
      <div className="evj-row" role="tablist" aria-label="Result types">
        {TABS.map(([k, name, Icon]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => go(k)}>
            <Icon size={18} aria-hidden /> {name}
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
                <div className="goj-plans">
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
      <AdultToggle me={me} on={adult} set={setAdult} />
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
    <div className="dsc plc">
      <header className="evj-lead dsc-city">
        <RemoteImg src={wideCover(hero.src)} alt={coverAlt(hero, city.name)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
        <CoverCredit ai={hero.ai} credit={city.imageCredit} />
        {mine && <em>Your city</em>}
        <span>{city.country.name}</span>
        <h1>{city.name}</h1>
        <p>
          {count(city._count.events, "event")}, {count(city._count.venues, "place")}, {count(city._count.communities, "community", "communities")}
        </p>
        <div className="mdp-actions">
          <Link className="mdp-btn mdp-primary" href={thingsToDoHref(city.slug)}>
            <CalendarDays size={20} aria-hidden /> What’s on this week
          </Link>
          {!mine && (
            <button
              type="button"
              className="mdp-btn"
              onClick={() => writeCity({ slug: city.slug, name: city.name, countryCode: city.countryCode, lat: city.lat, lng: city.lng, timezone: city.timezone })}
            >
              <MapPin size={20} aria-hidden /> Make this my city
            </button>
          )}
        </div>
      </header>
      <HubView embedded me={me} city={{ slug: city.slug, name: city.name }} />
      {!me && <JoinCard signedIn={false} />}
    </div>
  );
}

/** /discover/web: every outside post, with topic chips. Not indexed (lib/seo.ts). */
function WebView({ me }: { me: ModuleProps["me"] }) {
  const params = useSearchParams();
  const city = params.get("city");
  const topic = params.get("topic");
  const selected = useCity();
  return (
    <div className="dsc">
      <WebPostsBlock full headingLevel={1} signedIn={!!me} city={city} topic={topic} limit={20} myCity={selected ? { slug: selected.slug, name: selected.name } : null} />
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
