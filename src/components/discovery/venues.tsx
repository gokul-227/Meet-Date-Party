"use client";
import "@/app/detail-pages.css";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import "@/app/place-journey.css";
// Venues module: /venues (list + map split), /venues/favorites, /venues/new, /venues/:slug (tabbed venue page).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";
import { CoverCredit } from "@/components/cover-credit";
import {
  coverAlt,
  eventCover,
  venueCover,
  wideCover,
  type ImageCredit,
} from "@/lib/media/covers";
import {
  Clock,
  Copy,
  Globe,
  Heart,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Star,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/client";
import { ReportButton } from "@/components/safety/report-or-block";
import {
  AuthGate,
  GateButton,
  JoinCard,
  useGateReplayed,
  useRequireAuth,
} from "@/components/auth-gate";
import { VENUE_CATEGORIES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "./router";
import { useAction } from "./soc-ui";
import { CityPrompt } from "./city-prompt";
import { useCity, CitySelector } from "./shell-widgets";
import { SlippyMap, type Bounds } from "./map";
import {
  AdultToggle,
  Avatar,
  ErrorBox,
  Loading,
  NeedSignIn,
  OpenBadge,
  Status,
  VenueCard,
  fmtDate,
  useAdultPref,
  useApi,
  venueCategoryLabel,
  type EventCardT,
  type Person,
  type VenueItemT,
} from "./ev-common";

import { TitleBand } from "@/components/title-band/title-band";

function PlanHere({ venue }: { venue: VenueItemT }) {
  if (venue.adultOnly || venue.status !== "ACTIVE") return null;
  const href = "/go-together/new?" + new URLSearchParams({
    venue: venue.slug,
    city: venue.city.slug,
    title: venue.name.slice(0, 80),
  });
  return (
    <AuthGate action="go-together" title="Sign up to plan an outing" payload={{ kind: "nav", href }}>
      <Link href={href} className="mdp-btn">Plan an outing</Link>
    </AuthGate>
  );
}

export function VenuesModule(props: ModuleProps) {
  const [, a] = props.segments;
  if (!a) return <VenueSearch {...props} />;
  if (a === "new") return <VenueSubmit {...props} />;
  if (a === "favorites") return <VenueFavorites {...props} />;
  return <VenueDetail {...props} slug={a} />;
}

const VENUE_PAGE = 24;
/** Most places one map view loads; zooming in narrows the area (LIVE-018 follow-up). */
const VENUE_MAP_CAP = 100;
type ListResp = {
  items: VenueItemT[];
  total: number;
  nextCursor: string | null;
  center: { lat: number; lng: number } | null;
};

export function VenueSearch({
  me,
  presetCategories,
  title,
}: ModuleProps & { presetCategories?: string[]; title?: string }) {
  const city = useCity();
  const [adult, setAdult] = useAdultPref(!!me);
  const [f, setF] = useState({
    q: "",
    category: presetCategories ?? ([] as string[]),
    openNow: false,
    price: [] as number[],
    rating: 0,
    maxKm: "",
    sort: "rating",
  });
  const [qInput, setQInput] = useState("");
  // The list and markers follow the visible map area (PostGIS bbox on the server; the map debounces moves by 400 ms).
  const [bbox, setBbox] = useState<Bounds | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [map, setMap] = useState(false); // phones show the list or the map, larger screens both
  const [data, setData] = useState<ListResp | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [tick, setTick] = useState(0);
  const query = useMemo(() => {
    const p = new URLSearchParams({ limit: String(VENUE_MAP_CAP) });
    if (city) p.set("city", city.slug);
    if (f.q) p.set("q", f.q);
    if (f.category.length) p.set("category", f.category.join(","));
    if (f.openNow) p.set("openNow", "1");
    if (f.price.length) p.set("price", f.price.join(","));
    if (f.rating) p.set("rating", String(f.rating));
    if (f.maxKm) p.set("maxKm", f.maxKm);
    if (f.sort !== "rating") p.set("sort", f.sort);
    if (adult) p.set("adult", "1");
    if (bbox) for (const [k, v] of Object.entries(bbox)) p.set(k, v.toFixed(5));
    return p.toString();
  }, [city, f, adult, bbox]);
  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
    setLoading(true);
    setError("");
    api<ListResp>("venues?" + query)
      .then((r) => live && setData(r))
      .catch((e) => live && setError((e as Error).message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [query, tick]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
  useEffect(() => setBbox(null), [city]);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const center = city
    ? { lat: city.lat, lng: city.lng }
    : (data?.center ?? { lat: 48.8566, lng: 2.3522 });
  const items = data?.items ?? [];
  // LIVE-018: the map plots every result, the list renders a page at a time (was ~200 cards and images at once).
  const [shown, setShown] = useState(VENUE_PAGE);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- new results start again at the first page
  useEffect(() => setShown(VENUE_PAGE), [query]);
  const visible = items.slice(0, shown);
  const types = VENUE_CATEGORIES.filter(
    ([k]) => !presetCategories || presetCategories.includes(k),
  );
  const allTypes = f.category.length === (presetCategories?.length ?? 0);
  const extra = Number(f.rating > 0) + f.price.length + Number(!!f.maxKm);
  return (
    <div className="vn-page plc">
      <TitleBand
        title={title ?? "Places map"}
        tone="dusk"
        sub={city?.name}
        action={
          <AuthGate
            action="save"
            title="Sign up to save your favourite places"
            payload={{ kind: "nav", href: "/venues/favorites" }}
          >
            <Link className="mdp-btn" href="/venues/favorites">
              <Heart size={18} aria-hidden /> Saved places
            </Link>
          </AuthGate>
        }
      />
      <form
        className="evj-find"
        role="search"
        aria-label="Places"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: qInput.trim() });
        }}
      >
        <div className="evj-search">
          <Search size={22} aria-hidden />
          <input
            name="q"
            type="search"
            aria-label="Search places"
            placeholder="Bar, café or club"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
          />
          <button type="submit">Search</button>
        </div>
        <div className="evj-row" role="group" aria-label="Type of place">
          <button
            type="button"
            aria-pressed={f.openNow}
            onClick={() => set({ openNow: !f.openNow })}
          >
            Open now
          </button>
          <i aria-hidden />
          <button
            type="button"
            aria-pressed={allTypes}
            onClick={() => set({ category: presetCategories ?? [] })}
          >
            All
          </button>
          {types.map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={!allTypes && f.category.includes(k)}
              onClick={() =>
                set({
                  category:
                    !allTypes && f.category.includes(k)
                      ? (presetCategories ?? [])
                      : [k],
                })
              }
            >
              {l}
            </button>
          ))}
        </div>
        <div className="plc-tools">
          <CitySelector />
          <button type="button" className="mdp-btn plc-view" onClick={() => setMap(!map)}>
            {map ? <List size={18} aria-hidden /> : <MapIcon size={18} aria-hidden />}
            {map ? "List" : "Map"}
          </button>
          {presetCategories && <Link className="mdp-btn" href="/venues">Places map</Link>}
          <AuthGate
            action="create"
            title="Sign up to add a place"
            payload={{ kind: "nav", href: "/venues/new" }}
          >
            <Link className="mdp-btn" href="/venues/new">
              <Plus size={18} aria-hidden /> Add a place
            </Link>
          </AuthGate>
        </div>
        <details className="plc-more">
          <summary>
            <SlidersHorizontal size={19} aria-hidden /> More filters
            {extra ? ` (${extra})` : ""}
          </summary>
          <div>
            <div className="evj-row" role="group" aria-label="Rating and price">
              <button
                type="button"
                aria-pressed={f.rating === 4}
                onClick={() => set({ rating: f.rating === 4 ? 0 : 4 })}
              >
                Rated 4 or more
              </button>
              {[1, 2, 3, 4].map((p) => (
                <button
                  type="button"
                  key={p}
                  aria-pressed={f.price.includes(p)}
                  aria-label={`Price level ${p} of 4`}
                  onClick={() =>
                    set({
                      price: f.price.includes(p)
                        ? f.price.filter((x) => x !== p)
                        : [...f.price, p],
                    })
                  }
                >
                  {"€".repeat(p)}
                </button>
              ))}
              <AdultToggle signedIn={!!me} on={adult} set={setAdult} />
            </div>
            <div className="ev-row">
              <label>
                From centre
                <select
                  name="maxKm"
                  value={f.maxKm}
                  disabled={!city}
                  onChange={(e) => set({ maxKm: e.target.value })}
                >
                  <option value="">Any distance</option>
                  {[1, 2, 5, 10, 25].map((k) => (
                    <option key={k} value={k}>
                      Within {k} km
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Sort
                <select
                  name="sort"
                  value={f.sort}
                  onChange={(e) => set({ sort: e.target.value })}
                >
                  <option value="rating">
                    {items.length > 0 && items.every((v) => v.ratingCount === 0)
                      ? "Name"
                      : "Top rated"}
                  </option>
                  <option value="distance" disabled={!city}>
                    Nearest to centre
                  </option>
                  <option value="name">Name</option>
                </select>
              </label>
            </div>
          </div>
        </details>
      </form>
      <div className={`plc-split${map ? " plc-split--map" : ""}`}>
        <section className="plc-list" aria-label="Results">
          <p className="ev-count" aria-live="polite">
            {loading
              ? "Searching…"
              : `${(data?.total ?? 0).toLocaleString("en-GB")}${(data?.total ?? 0) >= 1000 ? "+" : ""} ${data?.total === 1 ? "place" : "places"} ${bbox ? "in this map area" : city ? `in ${city.name}` : ""}${(data?.total ?? 0) > items.length ? `. Showing the best ${items.length}, zoom in for more` : ""}`}
          </p>
          {error && (
            <ErrorBox error={error} retry={() => setTick((t) => t + 1)} />
          )}
          {loading && !data ? (
            <Loading label="Loading places" />
          ) : !items.length ? (
            <section className="goj-first">
              <h2>{city ? "No place matches" : "Which city?"}</h2>
              <p>
                {city
                  ? "Try another type, or move the map."
                  : "Choose a city to see its places."}
              </p>
              {city ? (
                <button
                  type="button"
                  className="mdp-btn mdp-primary"
                  onClick={() => {
                    setQInput("");
                    setBbox(null);
                    setF({
                      q: "",
                      category: presetCategories ?? [],
                      openNow: false,
                      price: [],
                      rating: 0,
                      maxKm: "",
                      sort: "rating",
                    });
                  }}
                >
                  Show every place
                </button>
              ) : (
                <CitySelector />
              )}
            </section>
          ) : (
            <ul className="vn-results">
              {visible.map((v) => (
                <li key={v.id} id={`vn-${v.id}`}>
                  <VenueCard
                    v={v}
                    selected={selected === v.id}
                    onSelect={() => setSelected(v.id)}
                    href={
                      presetCategories
                        ? `/nightlife/clubs/${v.slug}`
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          {items.length > shown && (
            <div className="vn-more">
              <p className="mdp-muted">
                Showing {shown} of {items.length} on the map
              </p>
              <button
                type="button"
                className="mdp-btn"
                onClick={() => setShown((n) => n + VENUE_PAGE)}
              >
                Show more places
              </button>
            </div>
          )}
        </section>
        <div className="plc-map">
          <SlippyMap
            key={city?.slug ?? "world"}
            center={center}
            zoom={city ? 13 : 4}
            label={`Map of places${city ? " in " + city.name : ""}`}
            markers={items.map((v) => ({
              id: v.id,
              lat: v.lat,
              lng: v.lng,
              label: v.name,
            }))}
            selectedId={selected}
            onSelect={(id) => {
              setSelected(id);
              // A marker for a card not rendered yet: grow the list to include it, then scroll to it.
              const at = items.findIndex((v) => v.id === id);
              if (at >= shown) {
                setShown(Math.ceil((at + 1) / VENUE_PAGE) * VENUE_PAGE);
                requestAnimationFrame(() =>
                  document
                    .getElementById(`vn-${id}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
                );
                return;
              }
              document
                .getElementById(`vn-${id}`)
                ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }}
            // The hidden map on a phone has no size, so it must not narrow the list to nothing.
            onViewChange={(b) => b.maxLat - b.minLat > 1e-4 && setBbox(b)}
          />
        </div>
      </div>
    </div>
  );
}

type VenueDetailT = VenueItemT & {
  imageCredit?: ImageCredit | null;
  description: string;
  /** Facts-only summary from the server when the listing has no description. */
  autoDescription?: string;
  website: string;
  phone: string;
  openingHours: string;
  hours: { day: string; text: string }[] | null;
  timezone: string;
  directions: { osm: string; geo: string };
  events: EventCardT[];
  reviews: {
    id: string;
    rating: number;
    body: string;
    updatedAt: string;
    user: Person;
    mine: boolean;
  }[];
  myReview: { rating: number; body: string; removed: boolean } | null;
  favorited: boolean;
  favorites: number;
  nearby: VenueItemT[];
  claimed: boolean;
  claimedByMe: boolean;
  claimPending: boolean;
  canEdit: boolean;
  isAdmin: boolean;
};

export function VenueDetail({
  slug,
  me,
  night,
}: ModuleProps & { slug: string; night?: boolean }) {
  const [adult, setAdult] = useAdultPref(!!me);
  const {
    data: v,
    error,
    loading,
    reload,
  } = useApi<VenueDetailT>(
    `venues/${encodeURIComponent(slug)}${adult ? "?adult=1" : ""}`,
  );
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({}),
    [busy, setBusy] = useState(false),
    [rating, setRating] = useState(0),
    [text, setText] = useState(""),
    [claimMsg, setClaimMsg] = useState("");
  const gate = useRequireAuth();
  useGateReplayed(() => reload());
  useEffect(() => {
    if (v?.myReview) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
      setRating(v.myReview.rating);
      setText(v.myReview.body);
    }
  }, [v]);
  if (loading && !v) return <Loading label="Loading place" />;
  if (error || !v) {
    const gated = /18\+/.test(error);
    return (
      <section className="mdp-card mdp-empty">
        <h1>{gated ? "18+ venue" : "Place unavailable"}</h1>
        <p>{error}</p>
        {gated && me && (
          <button
            className="mdp-btn mdp-primary"
            onClick={() => setAdult(true)}
          >
            I am 18+, show this place
          </button>
        )}
        <Link className="mdp-btn" href="/venues">
          Back to places
        </Link>
      </section>
    );
  }
  const act = async (fn: () => Promise<string>) => {
    if (!me) return void gate({ action: "other", target: v?.name });
    setBusy(true);
    setMsg({});
    try {
      setMsg({ ok: await fn() });
      reload();
    } catch (x) {
      setMsg({ err: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const copy = (s: string) =>
    navigator.clipboard.writeText(s).then(() => setMsg({ ok: "Copied." }));
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: v.name, url });
      else await copy(url);
    } catch {}
  };
  const pic = venueCover(v);
  const today = v.hours?.find(
    (h) =>
      h.day ===
      new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        timeZone: v.timezone,
      }).format(new Date()),
  );
  const about = v.description || v.autoDescription;
  return (
    <article
      className={
        "mdp-detail ev-detail vn-detail evj plc-one" +
        (night ? " nl-theme" : "")
      }
    >
      <header className="mdp-head ev-head evj-hero">
        <div className="mdp-cover">
          <RemoteImg
            src={wideCover(pic.src)}
            alt={coverAlt(pic, v.name)}
            fill
            sizes="(max-width: 1180px) 100vw, 1180px"
            preload
          />
          <CoverCredit ai={pic.ai} credit={v.imageCredit} />
        </div>
        <nav className="ev-crumbs evj-crumbs" aria-label="Breadcrumb">
          <Link href={night ? "/nightlife" : "/venues"}>
            ‹ {night ? "Nightlife" : "Places map"}
          </Link>
          {v.favorited && <Link href="/venues/favorites">Saved places ›</Link>}
        </nav>
        <div className="mdp-event-body">
          <div className="ev-head__title">
            <div className="ev-head__text">
              <p className="ev-badges">
                <OpenBadge open={v.openNow} />
                <span className="mdp-badge">
                  {venueCategoryLabel(v.category)}
                </span>
                {v.adultOnly && (
                  <span className="mdp-badge mdp-adult">18+</span>
                )}
                {v.status !== "ACTIVE" && (
                  <span className="mdp-badge">
                    Status: {v.status.replace("_", " ").toLowerCase()}
                  </span>
                )}
              </p>
              <h1>{v.name}</h1>
              <p className="ev-head__place">
                {[v.address, v.city.name].filter(Boolean).join(", ")}
              </p>
            </div>
          </div>
          <div className="ev-head__bar">
            <div className="mdp-actions">
              <PlanHere venue={v} />
              <a
                className="mdp-btn mdp-primary"
                href={v.directions.osm}
                target="_blank"
                rel="noreferrer"
              >
                <Navigation size={20} aria-hidden /> Directions
              </a>
              <button
                className="mdp-btn"
                disabled={busy}
                aria-pressed={v.favorited}
                onClick={() =>
                  gate(
                    {
                      action: "save",
                      target: v.name,
                      payload: {
                        kind: "api",
                        path: "saved/toggle",
                        body: {
                          targetType: "VENUE",
                          targetId: v.id,
                          saved: true,
                        },
                      },
                    },
                    () =>
                      act(async () =>
                        (
                          await api<{ favorited: boolean }>(
                            `venues/${v.id}/favorite`,
                            {},
                          )
                        ).favorited
                          ? "Saved."
                          : "Removed from saved.",
                      ),
                  )
                }
              >
                <Heart size={20} aria-hidden /> {v.favorited ? "Saved" : "Save"}
              </button>
            </div>
            <div className="mdp-actions ev-head__more">
              <a className="mdp-btn" href={v.directions.geo}>
                <MapPin size={18} aria-hidden /> Maps app
              </a>
              {v.phone && (
                <a
                  className="mdp-btn"
                  href={`tel:${v.phone.replace(/\s/g, "")}`}
                >
                  <Phone size={18} aria-hidden /> Call
                </a>
              )}
              {v.website && (
                <a
                  className="mdp-btn"
                  href={v.website}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                >
                  <Globe size={18} aria-hidden /> Website
                </a>
              )}
              <button className="mdp-btn" onClick={share}>
                <Share2 size={18} aria-hidden /> Share
              </button>
              {me && <ReportButton targetType="VENUE" targetId={v.id} />}
            </div>
          </div>
        </div>
      </header>
      <Status msg={msg} />

      <section className="hm-row" aria-labelledby="on-h">
        <div className="hm-row__head">
          <h2 id="on-h">What’s on here</h2>
        </div>
        {v.events.length ? (
          <ul className="hm-rail">
            {v.events.map((e) => (
              <li key={e.id}>
                <Link className="goj-plan" href={`/events/${e.slug}`}>
                  <RemoteImg src={eventCover(e).src} fill sizes="270px" />
                  <time dateTime={e.startsAt} suppressHydrationWarning>
                    {fmtDate(e.startsAt, e.timezone)}
                  </time>
                  <strong>{e.title}</strong>
                  <span>{e.counts.going} going</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="hm-ask">
            <p>
              <strong>Nothing planned yet</strong> Host something here and
              invite people.
            </p>
            <Link className="mdp-btn mdp-primary" href={`/events/new?venue=${encodeURIComponent(v.slug)}`}>
              Create an event
            </Link>
          </div>
        )}
      </section>

      <div className="mdp-columns">
        <div className="mdp-stack">
          <section className="mdp-card vn-info">
            <h2>Good to know</h2>
            <ul>
              <li>
                <Clock size={22} aria-hidden />
                {v.hours ? (
                  <details className="plc-hours">
                    <summary>
                      {today ? `Today ${today.text}` : "Opening hours"}
                    </summary>
                    <table className="vn-hours">
                      <caption className="sr-only">
                        Opening hours ({v.timezone})
                      </caption>
                      <tbody>
                        {v.hours.map((h) => (
                          <tr key={h.day}>
                            <th scope="row">{h.day}</th>
                            <td>{h.text}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                ) : (
                  <span>
                    {v.openingHours
                      ? `Listed as “${v.openingHours}”`
                      : "Opening hours not listed"}
                  </span>
                )}
              </li>
              {v.address && (
                <li>
                  <MapPin size={22} aria-hidden />
                  <address>{v.address}</address>
                  <button
                    className="vn-icon"
                    aria-label="Copy address"
                    onClick={() => copy(v.address)}
                  >
                    <Copy size={18} />
                  </button>
                </li>
              )}
              {v.phone && (
                <li>
                  <Phone size={22} aria-hidden /> <span>{v.phone}</span>
                </li>
              )}
              {v.website && (
                <li>
                  <Globe size={22} aria-hidden />{" "}
                  <span>{v.website.replace(/^https?:\/\//, "")}</span>
                </li>
              )}
              {v.priceLevel && (
                <li>
                  <Wallet size={22} aria-hidden />{" "}
                  <span>
                    {
                      ["Cheap", "Fair prices", "Expensive", "Very expensive"][
                        v.priceLevel - 1
                      ]
                    }{" "}
                    ({"€".repeat(v.priceLevel)})
                  </span>
                </li>
              )}
            </ul>
            {about && <p>{about}</p>}
            {v.tags.length > 0 && (
              <div className="mdp-chips">
                {v.tags.map((t) => (
                  <span key={t} className="mdp-badge">
                    {t}
                  </span>
                ))}
              </div>
            )}
            <p className="mdp-attribution">{v.source.label}</p>
          </section>
          <section className="mdp-card plc-reviews">
            <h2>
              {v.ratingCount > 0
                ? `${v.ratingAvg.toFixed(1)} of 5 from ${v.ratingCount} ${v.ratingCount === 1 ? "review" : "reviews"}`
                : "Been here?"}
            </h2>
            {me ? (
              v.myReview?.removed ? (
                <p className="mdp-muted">
                  Your review was removed by a moderator.
                </p>
              ) : (
                <form
                  className="mdp-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(
                      async () => (
                        await api(`venues/${v.id}/reviews`, {
                          rating,
                          body: text,
                        }),
                        "Review saved."
                      ),
                    );
                  }}
                >
                  <fieldset className="vn-stars">
                    <legend>Your rating</legend>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n}>
                        <input
                          type="radio"
                          name="rating"
                          value={n}
                          checked={rating === n}
                          onChange={() => setRating(n)}
                          required
                        />
                        <Star
                          size={22}
                          aria-hidden
                          className={n <= rating ? "vn-star" : ""}
                        />
                        <span className="sr-only">
                          {n} star{n > 1 ? "s" : ""}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <label>
                    Review (optional)
                    <textarea
                      name="text"
                      maxLength={3000}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                    />
                  </label>
                  <div className="ev-actions">
                    <button
                      className="mdp-btn mdp-primary"
                      disabled={busy || !rating}
                    >
                      {v.myReview ? "Update review" : "Post review"}
                    </button>
                    {v.myReview && (
                      <button
                        type="button"
                        className="mdp-btn"
                        disabled={busy}
                        onClick={() =>
                          act(
                            async () => (
                              await api(
                                `venues/${v.id}/reviews/mine/delete`,
                                {},
                              ),
                              (setRating(0), setText(""), "Review deleted.")
                            ),
                          )
                        }
                      >
                        Delete my review
                      </button>
                    )}
                  </div>
                </form>
              )
            ) : (
              <GateButton
                action="review"
                title={`Sign up to review ${v.name}`}
                className="mdp-btn"
              >
                Sign up to review
              </GateButton>
            )}
            {v.reviews.length > 0 && (
              <ul className="vn-reviews">
                {v.reviews.map((r) => (
                  <li key={r.id}>
                    <Avatar p={r.user} size={28} /> <b>{r.user.name}</b>{" "}
                    <span aria-label={`${r.rating} of 5 stars`}>
                      {"★".repeat(r.rating) + "☆".repeat(5 - r.rating)}
                    </span>{" "}
                    <time className="mdp-muted" dateTime={r.updatedAt}>
                      {fmtDate(r.updatedAt, undefined, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </time>
                    {r.body && <p>{r.body}</p>}
                    {v.isAdmin && !r.mine && (
                      <button
                        className="mdp-btn"
                        disabled={busy}
                        onClick={() =>
                          act(
                            async () => (
                              await api(
                                `venues/${v.id}/reviews/${r.id}/remove`,
                                {},
                              ),
                              "Review removed."
                            ),
                          )
                        }
                      >
                        Remove (admin)
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mdp-attribution">
              Reviews are written by members and are not verified visits.
            </p>
          </section>
        </div>
        <aside className="mdp-stack">
          <section className="mdp-card plc-where" aria-label="Location">
            <SlippyMap
              center={{ lat: v.lat, lng: v.lng }}
              zoom={16}
              label={`Map showing ${v.name}`}
              markers={[{ id: v.id, lat: v.lat, lng: v.lng, label: v.name }]}
              selectedId={v.id}
              dark={night}
            />
          </section>
          {!me && <JoinCard signedIn={false} />}
          <details
            className="mdp-card plc-own"
            open={v.claimedByMe || v.claimPending || undefined}
          >
            <summary>
              {v.claimedByMe ? "You manage this place" : "Is this your place?"}
            </summary>
            {v.claimedByMe ? (
              <p>You manage this listing.</p>
            ) : v.claimed ? (
              <p className="mdp-muted">
                This listing is managed by a verified owner.
              </p>
            ) : v.claimPending ? (
              <p className="mdp-muted">
                Your claim is waiting for review by an administrator.
              </p>
            ) : !me ? (
              <GateButton action="claim" target={v.name} className="mdp-btn">
                Sign up to claim
              </GateButton>
            ) : (
              <form
                className="mdp-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    async () => (
                      await api(`venues/${v.id}/claim`, { message: claimMsg }),
                      "Claim sent. An administrator will review it."
                    ),
                  );
                }}
              >
                <label>
                  How are you connected to this place?
                  <textarea
                    name="claimMsg"
                    required
                    minLength={10}
                    maxLength={1000}
                    value={claimMsg}
                    onChange={(e) => setClaimMsg(e.target.value)}
                  />
                </label>
                <button className="mdp-btn" disabled={busy}>
                  Request to claim
                </button>
              </form>
            )}
            {v.isAdmin && v.status !== "ACTIVE" && (
              <button
                className="mdp-btn mdp-primary"
                disabled={busy}
                onClick={() =>
                  act(
                    async () => (
                      await api(`venues/${v.id}/status`, { status: "ACTIVE" }),
                      "Approved."
                    ),
                  )
                }
              >
                Approve listing (admin)
              </button>
            )}
          </details>
        </aside>
      </div>
      {v.nearby.length > 0 && (
        <section className="hm-row" aria-labelledby="near-h">
          <div className="hm-row__head">
            <h2 id="near-h">Close by</h2>
          </div>
          <ul className="hm-rail">
            {v.nearby.map((n) => (
              <li key={n.id}>
                <VenueCard
                  v={n}
                  href={night ? `/nightlife/clubs/${n.slug}` : undefined}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function VenueFavorites({ me }: ModuleProps) {
  const { data, error, loading, reload } = useApi<VenueItemT[]>(
    me ? "venues/favorites" : null,
  );
  const action = useAction();
  const [removed, setRemoved] = useState<VenueItemT | null>(null);
  async function changeSave(venue: VenueItemT, saved: boolean) {
    const result = await action.run("saved/toggle", {
      targetType: "VENUE",
      targetId: venue.id,
      saved,
    });
    if (result) {
      setRemoved(saved ? null : venue);
      reload();
    }
  }
  if (!me) return <NeedSignIn what="see your saved places" />;
  return (
    <div className="vn-page plc">
      <TitleBand title="Saved places" tone="dusk" action={data?.length ? <Link href="/venues">Places map</Link> : undefined} />
      {removed && (
        <div className="mdp-actions" role="status">
          Removed {removed.name}.
          <button className="mdp-btn" disabled={action.busy} onClick={() => changeSave(removed, true)}>Undo</button>
        </div>
      )}
      {action.error && <p role="alert">{action.error}</p>}
      {error && <ErrorBox error={error} retry={reload} />}
      {error ? null : loading ? (
        <Loading />
      ) : !data?.length ? (
        <section className="goj-first">
          <h2>Keep the places you like</h2>
          <p>Tap Save on a place and it waits here for your next night out.</p>
          <Link className="mdp-btn mdp-primary" href="/venues">
            Find places
          </Link>
        </section>
      ) : (
        <ul className="vn-results">
          {data.map((v) => (
            <li key={v.id}>
              <VenueCard v={v} />
              <div className="mdp-actions">
                <PlanHere venue={v} />
                <button className="mdp-btn" disabled={action.busy} aria-label={`Remove ${v.name} from Saved places`} onClick={() => changeSave(v, false)}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// B8: suggest addresses from places we already list in this city (no outside service). Picking one fills the
// address and drops the pin there; the member can still move it on the map.
function AddressSuggestions({
  city,
  text,
  onPick,
}: {
  city: string;
  text: string;
  onPick: (s: VenueItemT) => void;
}) {
  const [items, setItems] = useState<VenueItemT[]>([]);
  const q = text.trim();
  useEffect(() => {
    if (q.length < 3) return;
    let live = true;
    const t = setTimeout(() => {
      api<ListResp>(`venues?${new URLSearchParams({ city, q, limit: "6" })}`)
        .then((r) => live && setItems(r.items.filter((i) => i.address)))
        .catch(() => live && setItems([]));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [city, q]);
  const shown = q.length < 3 ? [] : items.filter((i) => i.address !== q);
  return (
    <div className="venue-addr" id="venue-address-hint">
      {shown.length ? (
        <>
          <small className="mdp-muted" role="status">
            Addresses we already know in this city. Pick one to place the pin
            there.
          </small>
          <ul>
            {shown.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  className="venue-addr__pick"
                  onClick={() => onPick(i)}
                >
                  <MapPin size={16} aria-hidden /> <span>{i.address}</span>{" "}
                  <small className="mdp-muted">{i.name}</small>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <small className="mdp-muted">
          Or just tap the map.
        </small>
      )}
    </div>
  );
}

function VenueSubmit({ me }: ModuleProps) {
  const city = useCity();
  const [v, setV] = useState({
    name: "",
    category: "BAR",
    address: "",
    website: "",
    phone: "",
    openingHours: "",
    priceLevel: "",
    description: "",
    imageUrl: "",
    tags: "",
  });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null),
    [msg, setMsg] = useState<{ ok?: string; err?: string }>({}),
    [done, setDone] = useState<{ slug: string; status: string } | null>(null),
    [busy, setBusy] = useState(false);
  if (!me) return <NeedSignIn what="add a place" />;
  if (done)
    return (
      <section className="goj-first">
        <h1>
          {done.status === "ACTIVE"
            ? "Place published"
            : "Thanks, it's in review"}
        </h1>
        <p>
          {done.status === "ACTIVE"
            ? "The listing is live."
            : "A moderator checks new places before they appear. You can view it in the meantime."}
        </p>
        <Link className="mdp-btn mdp-primary" href={`/venues/${done.slug}`}>
          View place
        </Link>
      </section>
    );
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  return (
    <section className="plc plc-add">
      <header className="evj-head">
        <h1>Add a place{city ? ` in ${city.name}` : ""}</h1>
      </header>
      {!city ? (
        <CityPrompt path="/venues/new">
          Pick the city this place is in.
        </CityPrompt>
      ) : (
        <form
          className="mdp-form mdp-card"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pin) return setMsg({ err: "Tap the map where the place is." });
            setBusy(true);
            setMsg({});
            try {
              setDone(
                await api("venues", {
                  ...v,
                  city: city.slug,
                  lat: pin.lat,
                  lng: pin.lng,
                  priceLevel: v.priceLevel ? Number(v.priceLevel) : null,
                  tags: v.tags
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean),
                }),
              );
            } catch (x) {
              setMsg({ err: (x as Error).message });
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Name
            <input
              name="name"
              required
              minLength={2}
              maxLength={140}
              value={v.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </label>
          <fieldset className="plc-types">
            <legend>What is it?</legend>
            {VENUE_CATEGORIES.map(([k, l]) => (
              <label key={k}>
                <input
                  type="radio"
                  name="category"
                  value={k}
                  checked={v.category === k}
                  onChange={() => set({ category: k })}
                />
                <span>{l}</span>
              </label>
            ))}
          </fieldset>
          <label>
            Address
            <input
              name="address"
              maxLength={300}
              autoComplete="off"
              aria-describedby="venue-address-hint"
              value={v.address}
              onChange={(e) => set({ address: e.target.value })}
            />
          </label>
          <AddressSuggestions
            city={city.slug}
            text={v.address}
            onPick={(s) => {
              set({ address: s.address });
              setPin({ lat: s.lat, lng: s.lng });
            }}
          />
          <div>
            <span className="ev-label">Where is it? Tap the map.</span>
            <SlippyMap
              center={{ lat: city.lat, lng: city.lng }}
              zoom={13}
              label="Pick the place's location"
              onPick={setPin}
              markers={
                pin
                  ? [
                      {
                        id: "pin",
                        lat: pin.lat,
                        lng: pin.lng,
                        label: "Selected location",
                        tone: "pick",
                      },
                    ]
                  : []
              }
            />
            <small className="mdp-muted" role="status">
              {pin
                ? "Pin placed. Tap again to move it."
                : "With a keyboard: focus the map, move with the arrows, press Enter."}
            </small>
          </div>
          <details className="plc-extra">
            <summary>Add hours, website, photo and more</summary>
            <div>
              <label>
                Opening hours
                <input
                  name="openingHours"
                  maxLength={500}
                  placeholder="Mo-Fr 09:00-17:00; Sa 10:00-14:00"
                  aria-describedby="venue-hours-hint"
                  value={v.openingHours}
                  onChange={(e) => set({ openingHours: e.target.value })}
                />
                <small id="venue-hours-hint" className="mdp-muted">For example Tu-Sa 18:00-02:00, or 24/7.</small>
              </label>
              <div className="ev-row">
                <label>
                  Website
                  <input
                    name="website"
                    type="url"
                    value={v.website}
                    onChange={(e) => set({ website: e.target.value })}
                  />
                </label>
                <label>
                  Phone
                  <input
                    name="phone"
                    type="tel"
                    maxLength={40}
                    value={v.phone}
                    onChange={(e) => set({ phone: e.target.value })}
                  />
                </label>
                <label>
                  Price level
                  <select
                    name="priceLevel"
                    value={v.priceLevel}
                    onChange={(e) => set({ priceLevel: e.target.value })}
                  >
                    <option value="">Unknown</option>
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {"€".repeat(n)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Description
                <textarea
                  name="description"
                  maxLength={4000}
                  value={v.description}
                  onChange={(e) => set({ description: e.target.value })}
                />
              </label>
              <label>
                Link to a photo (https)
                <input
                  name="imageUrl"
                  type="url"
                  value={v.imageUrl}
                  onChange={(e) => set({ imageUrl: e.target.value })}
                />
              </label>
              <label>
                Tags (comma-separated)
                <input
                  name="tags"
                  value={v.tags}
                  onChange={(e) => set({ tags: e.target.value })}
                />
              </label>
            </div>
          </details>
          <Status msg={msg} />
          <button className="mdp-btn mdp-primary" disabled={busy}>
            Add this place
          </button>
        </form>
      )}
    </section>
  );
}
