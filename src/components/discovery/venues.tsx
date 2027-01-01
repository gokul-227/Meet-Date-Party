"use client";
import { HeadArt } from "@/components/artwork/head-art";
import "@/app/detail-pages.css";
// Venues module: /venues (list + map split), /venues/favorites, /venues/new, /venues/:slug (tabbed venue page).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";
import { CoverCredit } from "@/components/cover-credit";
import { coverAlt, venueCover, type ImageCredit } from "@/lib/media/covers";
import { CalendarDays, Copy, Heart, Navigation, Share2, Star, MapPin, Globe, Phone, Clock} from "lucide-react";
import { api } from "@/lib/client";
import { ReportButton } from "@/components/safety/report-or-block";
import { AuthGate, GateButton, JoinCard, useGateReplayed, useRequireAuth } from "@/components/auth-gate";
import { VENUE_CATEGORIES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "./router";
import { CityPrompt } from "./city-prompt";
import { useCity, CitySelector } from "./shell-widgets";
import { SlippyMap, type Bounds } from "./map";
import { AdultToggle, Avatar, Empty, ErrorBox, EventCard, Loading, NeedSignIn, OpenBadge, Status, VenueCard, fmtDate, useAdultPref, useApi, venueCategoryLabel, type EventCardT, type Person, type VenueItemT } from "./ev-common";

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
type ListResp = { items: VenueItemT[]; total: number; nextCursor: string | null; center: { lat: number; lng: number } | null };

export function VenueSearch({ me, presetCategories, title }: ModuleProps & { presetCategories?: string[]; title?: string }) {
  const city = useCity();
  const [adult, setAdult] = useAdultPref(!!me);
  const [f, setF] = useState({ q: "", category: presetCategories ?? ([] as string[]), openNow: false, price: [] as number[], rating: 0, maxKm: "", sort: "rating" });
  const [qInput, setQInput] = useState("");
  // The list and markers follow the visible map area (PostGIS bbox on the server; the map debounces moves by 400 ms).
  const [bbox, setBbox] = useState<Bounds | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [panel, setPanel] = useState(true);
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
  const center = city ? { lat: city.lat, lng: city.lng } : (data?.center ?? { lat: 48.8566, lng: 2.3522 });
  const items = data?.items ?? [];
  // LIVE-018: the map plots every result, the list renders a page at a time (was ~200 cards and images at once).
  const [shown, setShown] = useState(VENUE_PAGE);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- new results start again at the first page
  useEffect(() => setShown(VENUE_PAGE), [query]);
  const visible = items.slice(0, shown);
  return (
    <div className="vn-page">
      <header className="mdp-page-head">
        <div>
          <h1>{title ?? "Places"}{city ? ` in ${city.name}` : ""}</h1>
          <p className="mdp-muted">Find bars, clubs, music venues and places to meet. Listings come from OpenStreetMap and members, and moderators review submissions.</p>
        </div>
        <nav className="ev-actions">
          <AuthGate action="save" title="Sign up to save your favourite places" payload={{ kind: "nav", href: "/venues/favorites" }}>
            <Link className="mdp-btn" href="/venues/favorites">
              <Heart size={16} aria-hidden /> Saved places
            </Link>
          </AuthGate>
          <AuthGate action="create" title="Sign up to add a place" payload={{ kind: "nav", href: "/venues/new" }}>
            <Link className="mdp-btn mdp-primary" href="/venues/new">
              Add a place
            </Link>
          </AuthGate>
        </nav>
        <HeadArt name="places" priority />
      </header>
      <div className={"vn-split" + (panel ? "" : " vn-collapsed")}>
        <section className="vn-panel" aria-label="Results">
          <form
            className="ev-search"
            role="search"
            aria-label="Places"
            onSubmit={(e) => {
              e.preventDefault();
              set({ q: qInput.trim() });
            }}
          >
            <input name="q" type="search" aria-label="Search places" placeholder="Search places" value={qInput} onChange={(e) => setQInput(e.target.value)} />
            <button className="mdp-btn">Search</button>
          </form>
          <div className="mdp-chips" role="group" aria-label="Quick filters">
            <button className="mdp-chip" aria-pressed={f.openNow} onClick={() => set({ openNow: !f.openNow })}>
              Open now
            </button>
            <button className="mdp-chip" aria-pressed={f.rating === 4} onClick={() => set({ rating: f.rating === 4 ? 0 : 4 })}>
              Rating 4+
            </button>
            {[1, 2, 3, 4].map((p) => (
              <button key={p} className="mdp-chip" aria-pressed={f.price.includes(p)} aria-label={`Price level ${p} of 4`} onClick={() => set({ price: f.price.includes(p) ? f.price.filter((x) => x !== p) : [...f.price, p] })}>
                {"€".repeat(p)}
              </button>
            ))}
            <AdultToggle signedIn={!!me} on={adult} set={setAdult} />
          </div>
          <div className="ev-row">
            <label>
              Type
              <select name="category" value={f.category.length === 1 ? f.category[0] : f.category.length ? "__multi" : ""} onChange={(e) => set({ category: e.target.value ? [e.target.value] : (presetCategories ?? []) })}>
                <option value="">{presetCategories ? "All nightlife" : "All types"}</option>
                {f.category.length > 1 && <option value="__multi">Several types</option>}
                {VENUE_CATEGORIES.filter(([k]) => !presetCategories || presetCategories.includes(k)).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label>
              From centre
              <select name="maxKm" value={f.maxKm} disabled={!city} onChange={(e) => set({ maxKm: e.target.value })}>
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
              <select name="sort" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>
                <option value="rating">{items.length > 0 && items.every((v) => v.ratingCount === 0) ? "Name" : "Top rated"}</option>
                <option value="distance" disabled={!city}>
                  Nearest to centre
                </option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>
          <p className="ev-count" aria-live="polite">
            {loading
              ? "Searching…"
              : `${(data?.total ?? 0).toLocaleString("en-GB")}${(data?.total ?? 0) >= 1000 ? "+" : ""} ${data?.total === 1 ? "place" : "places"} ${bbox ? "in this map area" : city ? `in ${city.name}` : ""}${(data?.total ?? 0) > items.length ? ` · top ${items.length} by rating shown, zoom in for more` : ""}`}
          </p>
          {error && <ErrorBox error={error} retry={() => setTick((t) => t + 1)} />}
          {loading && !data ? (
            <Loading label="Loading places" />
          ) : !items.length ? (
            <Empty art="place" title="No places found">
              <p>{city ? "No listed places match. Places are imported by administrators from OpenStreetMap or added by the community." : "Choose a city to see its places."}</p>
              {!city && <CitySelector />}
            </Empty>
          ) : (
            <ul className="vn-results">
              {visible.map((v) => (
                <li key={v.id} id={`vn-${v.id}`}>
                  <VenueCard v={v} selected={selected === v.id} onSelect={() => setSelected(v.id)} />
                </li>
              ))}
            </ul>
          )}
          {items.length > shown && (
            <div className="vn-more">
              <p className="mdp-muted">
                Showing {shown} of {items.length} on the map
              </p>
              <button type="button" className="mdp-btn" onClick={() => setShown((n) => n + VENUE_PAGE)}>
                Show more places
              </button>
            </div>
          )}
        </section>
        <div className="vn-mapwrap">
          <button className="vn-collapse" aria-expanded={panel} aria-label={panel ? "Hide list" : "Show list"} onClick={() => setPanel(!panel)}>
            {panel ? "‹" : "›"}
          </button>
          <SlippyMap
            center={center}
            zoom={city ? 13 : 4}
            label={`Map of places${city ? " in " + city.name : ""}`}
            markers={items.map((v) => ({ id: v.id, lat: v.lat, lng: v.lng, label: v.name }))}
            selectedId={selected}
            onSelect={(id) => {
              setSelected(id);
              // A marker for a card not rendered yet: grow the list to include it, then scroll to it.
              const at = items.findIndex((v) => v.id === id);
              if (at >= shown) {
                setShown(Math.ceil((at + 1) / VENUE_PAGE) * VENUE_PAGE);
                requestAnimationFrame(() => document.getElementById(`vn-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
                return;
              }
              document.getElementById(`vn-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }}
            onViewChange={setBbox}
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
  reviews: { id: string; rating: number; body: string; updatedAt: string; user: Person; mine: boolean }[];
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

export function VenueDetail({ slug, me, night }: ModuleProps & { slug: string; night?: boolean }) {
  const [adult, setAdult] = useAdultPref(!!me);
  const { data: v, error, loading, reload } = useApi<VenueDetailT>(`venues/${encodeURIComponent(slug)}${adult ? "?adult=1" : ""}`);
  const [tab, setTab] = useState<"overview" | "upcoming" | "reviews" | "nearby">("overview");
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
          <button className="mdp-btn mdp-primary" onClick={() => setAdult(true)}>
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
  const copy = (s: string) => navigator.clipboard.writeText(s).then(() => setMsg({ ok: "Copied." }));
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: v.name, url });
      else await copy(url);
    } catch {}
  };
  return (
    <article className={"mdp-detail vn-detail" + (night ? " nl-theme" : "")}>
      <header className="mdp-head">
        <div className="mdp-cover">
          <RemoteImg src={venueCover(v).src} alt={coverAlt(venueCover(v), v.name)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
          <CoverCredit ai={venueCover(v).ai} credit={v.imageCredit} />
        </div>
        <div className="mdp-summary">
          <nav className="mdp-muted" aria-label="Breadcrumb">
            <Link href={night ? "/nightlife" : "/venues"}>‹ {night ? "Nightlife" : "Places"}</Link> · {v.city.name}
          </nav>
          <h1>{v.name}</h1>
          <p className="ev-badges">
            <span className="mdp-badge">{venueCategoryLabel(v.category)}</span>
            <OpenBadge open={v.openNow} />
            {v.adultOnly && <span className="mdp-badge mdp-adult">18+</span>}
            {v.status !== "ACTIVE" && <span className="mdp-badge">Status: {v.status.replace("_", " ").toLowerCase()}</span>}
            <span className="mdp-badge">{v.source.label}</span>
          </p>
          <div className="mdp-actions">
            <button className={"mdp-btn" + (v.favorited ? "" : " mdp-primary")} disabled={busy} aria-pressed={v.favorited} onClick={() => gate({ action: "save", target: v.name, payload: { kind: "api", path: "saved/toggle", body: { targetType: "VENUE", targetId: v.id, saved: true } } }, () => act(async () => ((await api<{ favorited: boolean }>(`venues/${v.id}/favorite`, {})).favorited ? "Saved." : "Removed from saved.")))}>
              <Heart size={16} aria-hidden /> {v.favorited ? "Saved" : "Save"} · {v.favorites}
            </button>
            <a className="mdp-btn" href={v.directions.osm} target="_blank" rel="noreferrer">
              <Navigation size={18} aria-hidden /> Directions
            </a>
            <a className="mdp-btn" href={v.directions.geo}>
              <MapPin size={18} aria-hidden /> Maps app
            </a>
            <button className="mdp-btn" onClick={share}>
              <Share2 size={18} aria-hidden /> Share
            </button>
            <button className="mdp-btn" onClick={() => setTab("nearby")}>
              <Star size={18} aria-hidden /> Nearby
            </button>
            {me && <ReportButton targetType="VENUE" targetId={v.id} />}
          </div>
        </div>

        <div className="mdp-detail-tabs" role="tablist" aria-label="Sections">
          {(
            [
              ["overview", "Overview"],
              ["upcoming", `Upcoming (${v.events.length})`],
              ["reviews", `Reviews (${v.ratingCount})`],
              ["nearby", "Nearby"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
      </header>
      <section className="ev-overview vn-detail-overview" aria-label="Place details at a glance"><div><span className="ev-overview-icon ev-overview-orange" aria-hidden="true"><MapPin size={20} /></span><span><b>{v.city.name}</b><small>City</small></span></div><div><span className="ev-overview-icon ev-overview-blue" aria-hidden="true"><Star size={20} /></span><span><b>{v.ratingCount ? `${v.ratingAvg.toFixed(1)} · ${v.ratingCount}` : "No ratings yet"}</b><small>Visitor ratings</small></span></div><div><span className="ev-overview-icon ev-overview-green" aria-hidden="true"><CalendarDays size={20} /></span><span><b>{v.events.length}</b><small>Upcoming events</small></span></div></section>
      <Status msg={msg} />

      {tab === "overview" && (
        <div className="mdp-columns">
          <div className="mdp-stack">
            <section className="mdp-card vn-info">
              <h2>About</h2>
              <ul>
                <li>
                  <MapPin size={16} aria-hidden />
                  <address>{v.address || "Address not listed"}</address>
                  {v.address && (
                    <button className="vn-icon" aria-label="Copy address" onClick={() => copy(v.address)}>
                      <Copy size={14} />
                    </button>
                  )}
                </li>
                <li>
                  <Globe size={16} aria-hidden />
                  {v.website ? (
                    <a href={v.website} target="_blank" rel="noopener noreferrer nofollow">
                      {v.website.replace(/^https?:\/\//, "")}
                    </a>
                  ) : (
                    <span className="mdp-muted">No website listed</span>
                  )}
                </li>
                <li>
                  <Phone size={16} aria-hidden />
                  {v.phone ? (
                    <a href={`tel:${v.phone.replace(/\s/g, "")}`}>
                      {v.phone}
                    </a>
                  ) : (
                    <span className="mdp-muted">No phone listed</span>
                  )}
                </li>
                <li>
                  <Clock size={16} aria-hidden />
                  <div>
                    {v.hours ? (
                      <table className="vn-hours">
                        <caption className="sr-only">Opening hours ({v.timezone})</caption>
                        <tbody>
                          {v.hours.map((h) => (
                            <tr key={h.day}>
                              <th scope="row">{h.day}</th>
                              <td>{h.text}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <span className="mdp-muted">{v.openingHours ? `Hours unknown (listed as “${v.openingHours}”)` : "Hours not listed"}</span>
                    )}
                  </div>
                </li>
                {v.priceLevel && <li>Price level: {"€".repeat(v.priceLevel)} of €€€€</li>}
              </ul>
              {v.description ? <p>{v.description}</p> : v.autoDescription ? <p>{v.autoDescription}</p> : null}
              {v.tags.length > 0 && <p className="mdp-muted">{v.tags.join(" · ")}</p>}
            </section>
            {v.events.length > 0 && (
              <section>
                <h2>Coming up</h2>
                <div className="mdp-grid">
                  {v.events.slice(0, 4).map((e) => (
                    <EventCard key={e.id} e={e} />
                  ))}
                </div>
              </section>
            )}
          </div>
          <aside className="mdp-stack">
            <section className="mdp-card">
              <h2>Location</h2>
              <SlippyMap center={{ lat: v.lat, lng: v.lng }} zoom={16} label={`Map showing ${v.name}`} markers={[{ id: v.id, lat: v.lat, lng: v.lng, label: v.name }]} selectedId={v.id} dark={night} />
            </section>
            <section className="mdp-card">
              <h2>Stats</h2>
              <p>
                {v.events.length} upcoming events · {v.ratingCount ? `${v.ratingAvg.toFixed(1)} ★ from ${v.ratingCount} reviews` : "no reviews yet"} · saved by {v.favorites}
              </p>
            </section>
            {!me && <JoinCard signedIn={false} />}
            <section className="mdp-card">
              <h2>Own this place?</h2>
              {v.claimedByMe ? (
                <p>You manage this listing.</p>
              ) : v.claimed ? (
                <p className="mdp-muted">This listing is managed by a verified owner.</p>
              ) : v.claimPending ? (
                <p className="mdp-muted">Your claim is waiting for review by an administrator.</p>
              ) : !me ? (
                <GateButton action="claim" target={v.name} className="mdp-btn">
                  Sign up to claim
                </GateButton>
              ) : (
                <form
                  className="mdp-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(async () => (await api(`venues/${v.id}/claim`, { message: claimMsg }), "Claim sent. An administrator will review it."));
                  }}
                >
                  <label>
                    How are you connected to this place?
                    <textarea name="claimMsg" required minLength={10} maxLength={1000} value={claimMsg} onChange={(e) => setClaimMsg(e.target.value)} />
                  </label>
                  <button className="mdp-btn" disabled={busy}>
                    Request to claim
                  </button>
                </form>
              )}
              {v.isAdmin && v.status !== "ACTIVE" && (
                <button className="mdp-btn mdp-primary" disabled={busy} onClick={() => act(async () => (await api(`venues/${v.id}/status`, { status: "ACTIVE" }), "Approved."))}>
                  Approve listing (admin)
                </button>
              )}
            </section>
          </aside>
        </div>
      )}

      {tab === "upcoming" &&
        (v.events.length ? (
          <div className="mdp-grid">
            {v.events.map((e) => (
              <EventCard key={e.id} e={e} />
            ))}
          </div>
        ) : (
          <Empty title="No upcoming events here">
            <p>
              Organizers can pick this place when they <Link href="/events/new">create an event</Link>.
            </p>
          </Empty>
        ))}

      {tab === "reviews" && (
        <section className="mdp-card">
          <h2>
            Reviews {v.ratingCount > 0 && <span className="mdp-muted">· {v.ratingAvg.toFixed(1)} ★ ({v.ratingCount})</span>}
          </h2>
          <p className="mdp-attribution">Reviews are written by members and are not verified visits.</p>
          {me ? (
            v.myReview?.removed ? (
              <p className="mdp-muted">Your review was removed by a moderator.</p>
            ) : (
              <form
                className="mdp-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(async () => (await api(`venues/${v.id}/reviews`, { rating, body: text }), "Review saved."));
                }}
              >
                <fieldset className="vn-stars">
                  <legend>Your rating</legend>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n}>
                      <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} required />
                      <Star size={22} aria-hidden className={n <= rating ? "vn-star" : ""} />
                      <span className="sr-only">
                        {n} star{n > 1 ? "s" : ""}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <label>
                  Review (optional)
                  <textarea name="text" maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} />
                </label>
                <div className="ev-actions">
                  <button className="mdp-btn mdp-primary" disabled={busy || !rating}>
                    {v.myReview ? "Update review" : "Post review"}
                  </button>
                  {v.myReview && (
                    <button type="button" className="mdp-btn" disabled={busy} onClick={() => act(async () => (await api(`venues/${v.id}/reviews/mine/delete`, {}), (setRating(0), setText(""), "Review deleted.")))}>
                      Delete my review
                    </button>
                  )}
                </div>
              </form>
            )
          ) : (
            <GateButton action="review" title={`Sign up to review ${v.name}`} className="mdp-btn">
              Sign up to review
            </GateButton>
          )}
          {v.reviews.length === 0 ? (
            <p className="mdp-muted">No reviews yet.</p>
          ) : (
            <ul className="vn-reviews">
              {v.reviews.map((r) => (
                <li key={r.id}>
                  <Avatar p={r.user} size={28} /> <b>{r.user.name}</b> <span aria-label={`${r.rating} of 5 stars`}>{"★".repeat(r.rating) + "☆".repeat(5 - r.rating)}</span>{" "}
                  <time className="mdp-muted" dateTime={r.updatedAt}>
                    {fmtDate(r.updatedAt, undefined, { day: "numeric", month: "short", year: "numeric" })}
                  </time>
                  {r.body && <p>{r.body}</p>}
                  {v.isAdmin && !r.mine && (
                    <button className="mdp-btn" disabled={busy} onClick={() => act(async () => (await api(`venues/${v.id}/reviews/${r.id}/remove`, {}), "Review removed."))}>
                      Remove (admin)
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === "nearby" &&
        (v.nearby.length ? (
          <ul className="vn-results">
            {v.nearby.map((n) => (
              <li key={n.id}>
                <VenueCard v={n} href={night ? `/nightlife/clubs/${n.slug}` : undefined} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty art="place" title="No other listed places within 3 km" />
        ))}
    </article>
  );
}

function VenueFavorites({ me }: ModuleProps) {
  const { data, error, loading, reload } = useApi<VenueItemT[]>(me ? "venues/favorites" : null);
  if (!me) return <NeedSignIn what="see your saved places" />;
  return (
    <div className="ev-page">
      <header className="mdp-page-head">
        <div className="ev-directory-title"><span className="ev-directory-icon ev-directory-pink" aria-hidden="true"><Heart size={21} /></span><div><span className="mdp-kicker">Your shortlist</span><h1>Saved places</h1><p className="mdp-muted">Places you saved for a future night out.</p></div></div>
        <HeadArt name="places" priority />
      </header>
      {error && <ErrorBox error={error} retry={reload} />}
      {loading ? (
        <Loading />
      ) : !data?.length ? (
        <Empty art="saved" title="No saved places">
          <p>
            Tap Save on any <Link href="/venues">place</Link> to keep it here.
          </p>
        </Empty>
      ) : (
        <ul className="vn-results">
          {data.map((v) => (
            <li key={v.id}>
              <VenueCard v={v} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// B8: suggest addresses from places we already list in this city (no outside service). Picking one fills the
// address and drops the pin there; the member can still move it on the map.
function AddressSuggestions({ city, text, onPick }: { city: string; text: string; onPick: (s: VenueItemT) => void }) {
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
    return () => { live = false; clearTimeout(t); };
  }, [city, q]);
  const shown = q.length < 3 ? [] : items.filter((i) => i.address !== q);
  return (
    <div className="venue-addr" id="venue-address-hint">
      {shown.length ? (
        <>
          <small className="mdp-muted" role="status">Addresses we already know in this city. Pick one to place the pin there.</small>
          <ul>
            {shown.map((i) => (
              <li key={i.id}>
                <button type="button" className="venue-addr__pick" onClick={() => onPick(i)}>
                  <MapPin size={16} aria-hidden /> <span>{i.address}</span> <small className="mdp-muted">{i.name}</small>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <small className="mdp-muted">Type the street: we suggest addresses of places already listed here. Otherwise click the map.</small>
      )}
    </div>
  );
}

function VenueSubmit({ me }: ModuleProps) {
  const city = useCity();
  const [v, setV] = useState({ name: "", category: "BAR", address: "", website: "", phone: "", openingHours: "", priceLevel: "", description: "", imageUrl: "", tags: "" });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null),
    [msg, setMsg] = useState<{ ok?: string; err?: string }>({}),
    [done, setDone] = useState<{ slug: string; status: string } | null>(null),
    [busy, setBusy] = useState(false);
  if (!me) return <NeedSignIn what="add a place" />;
  if (done)
    return (
      <section className="mdp-card">
        <h1>{done.status === "ACTIVE" ? "Place published" : "Thanks, it's in review"}</h1>
        <p>{done.status === "ACTIVE" ? "The listing is live." : "A moderator checks new places before they appear. You can view it in the meantime."}</p>
        <Link className="mdp-btn mdp-primary" href={`/venues/${done.slug}`}>
          View place
        </Link>
      </section>
    );
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  return (
    <section className="mdp-card venue-submit-card">
      <header className="venue-submit-head"><div><span className="mdp-kicker">Share a local favourite</span><h1>Add a place</h1><p className="mdp-muted">Help people discover a venue that brings your city to life.</p></div><HeadArt name="places" priority /></header>
      {!city ? (
        <CityPrompt path="/venues/new">Pick the city this place is in.</CityPrompt>
      ) : (
        <form
          className="mdp-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pin) return setMsg({ err: "Click the map to place the pin." });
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
                  tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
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
            <input name="name" required minLength={2} maxLength={140} value={v.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label>
            Type
            <select name="category" value={v.category} onChange={(e) => set({ category: e.target.value })}>
              {VENUE_CATEGORIES.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="ev-label">Location in {city.name}: click the map (or focus it and press Enter) to drop the pin</span>
            <SlippyMap center={{ lat: city.lat, lng: city.lng }} zoom={13} label="Pick the place's location" onPick={setPin} markers={pin ? [{ id: "pin", lat: pin.lat, lng: pin.lng, label: "Selected location", tone: "pick" }] : []} />
            <small className="mdp-muted">{pin ? `Pin: ${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}` : "No pin yet."}</small>
          </div>
          <label>
            Address
            <input name="address" maxLength={300} autoComplete="off" aria-describedby="venue-address-hint" value={v.address} onChange={(e) => set({ address: e.target.value })} />
          </label>
          <AddressSuggestions city={city.slug} text={v.address} onPick={(s) => { set({ address: s.address }); setPin({ lat: s.lat, lng: s.lng }); }} />
          <label>
            Opening hours (optional)
            <input name="openingHours" maxLength={500} placeholder="Mo-Fr 09:00-17:00; Sa 10:00-14:00" aria-describedby="venue-hours-hint" value={v.openingHours} onChange={(e) => set({ openingHours: e.target.value })} />
            <small id="venue-hours-hint" className="mdp-muted">
              Days, then times, separated by “;”. For example: Tu-Sa 18:00-02:00 for a bar open Tuesday to Saturday
              evenings, or 24/7. Leave it empty if you are not sure: the place is still listed.
            </small>
          </label>
          <div className="ev-row">
            <label>
              Website
              <input name="website" type="url" value={v.website} onChange={(e) => set({ website: e.target.value })} />
            </label>
            <label>
              Phone
              <input name="phone" type="tel" maxLength={40} value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
            </label>
            <label>
              Price level
              <select name="priceLevel" value={v.priceLevel} onChange={(e) => set({ priceLevel: e.target.value })}>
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
            <textarea name="description" maxLength={4000} value={v.description} onChange={(e) => set({ description: e.target.value })} />
          </label>
          <label>
            Photo URL (https, optional)
            <input name="imageUrl" type="url" value={v.imageUrl} onChange={(e) => set({ imageUrl: e.target.value })} />
          </label>
          <label>
            Tags (comma-separated)
            <input name="tags" value={v.tags} onChange={(e) => set({ tags: e.target.value })} />
          </label>
          <Status msg={msg} />
          <button className="mdp-btn mdp-primary" disabled={busy}>
            Submit for review
          </button>
        </form>
      )}
    </section>
  );
}
