"use client";
import "@/app/event-journey.css";
import { Modal } from "@/components/ui/modal";
// /events: city listing. City header, sticky control bar (feed tabs + filter pills with counts), result count,
// popular rail, day-grouped rows with "Load more" (layout per UI_UX_REFERENCE_LIBRARY_B S1-S3, original design).
import { useRequireAuth } from "@/components/auth-gate";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, CalendarPlus, FileUp, LayoutGrid, List, Search, SlidersHorizontal, Ticket } from "lucide-react";
import { RemoteImg } from "@/components/remote-img";
import { eventCover, wideCover } from "@/lib/media/covers";
import { api } from "@/lib/client";
import { EVENT_CATEGORIES, MUSIC_GENRES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "./router";
import { CitySelector, useCity } from "./shell-widgets";
import { usePrefetchCity } from "./prefetch";
import { AdultToggle, Empty, ErrorBox, EventCard, Loading, genreLabel, priceText, useAdultPref, whenText, type EventCardT } from "./ev-common";
import { DayGroupedList } from "./ev-list";
import { ExploreRail } from "./explore-rail";
import { FilterSheet } from "./ev-filter-sheet";
import { usePrefetched, usePrefetchSearch } from "./prefetch";
import { buildEventsQuery, parseEventFilters, type EventFilters } from "@/lib/discovery/events-query";

export const PRESETS: [string, string][] = [
  ["tonight", "Tonight"],
  ["weekend", "This weekend"],
  ["upcoming", "Any date"],
  ["today", "Today"],
  ["this-week", "Next 7 days"],
  ["custom", "Pick dates"],
];
// The dates people ask for first; "Pick dates" opens the calendar.
const QUICK_DATES: [string, string][] = [
  ["upcoming", "Any date"],
  ["today", "Today"],
  ["weekend", "This weekend"],
  ["this-week", "Next 7 days"],
];
type F = EventFilters;
type Sheet = null | "date" | "genre" | "more";

export function EventsDiscover({ me }: ModuleProps) {
  const gate = useRequireAuth();
  const city = useCity();
  const [adult, setAdult] = useAdultPref(!!me);
  // Filters come from the request's query string (identical on the server and at hydration).
  const search = usePrefetchSearch();
  const [f, setF] = useState<F>(() => parseEventFilters(search));
  const [qInput, setQInput] = useState(f.q),
    [view, setView] = useState<"rows" | "grid">("grid"),
    [sheet, setSheet] = useState<Sheet>(null);
  type ListResp = { items: EventCardT[]; nextCursor: string | null; total: number | null };
  type Facets = { category: Record<string, number>; genre: Record<string, number> };
  // Server-prefetched first page (see prefetch.tsx) for the filters in the URL and the saved city, no 18+.
  const seedCity = usePrefetchCity();
  const firstQuery = buildEventsQuery(parseEventFilters(search), seedCity?.slug ?? null, false);
  const popularPath = (slug: string, adultOn: boolean) => `events?city=${slug}&sort=popularity&limit=4${adultOn ? "&adult=1" : ""}`;
  const seedPopular = usePrefetched<{ items: EventCardT[] }>(seedCity ? popularPath(seedCity.slug, false) : null);
  const seedList = usePrefetched<ListResp>("events?" + firstQuery),
    seedFacets = usePrefetched<Facets>("events/facets?" + firstQuery);
  const seeded = useRef(seedList ? firstQuery : null);
  const [items, setItems] = useState<EventCardT[]>(seedList?.items ?? []),
    [popular, setPopular] = useState<EventCardT[]>(() => (seedPopular?.items ?? []).filter((e) => e.counts.going + e.counts.interested > 0)),
    [total, setTotal] = useState<number | null>(seedList?.total ?? null),
    [cursor, setCursor] = useState<string | null>(seedList?.nextCursor ?? null),
    [loading, setLoading] = useState(!seedList),
    [more, setMore] = useState(false),
    [error, setError] = useState(""),
    [tick, setTick] = useState(0),
    [facets, setFacets] = useState<Facets | null>(seedFacets ?? null);

  const build = useCallback((x: F) => buildEventsQuery(x, city?.slug ?? null, adult), [city, adult]);
  const query = useMemo(() => build(f), [build, f]);

  useEffect(() => {
    // The server already rendered this exact query: keep it and skip the mount fetch.
    if (seeded.current === query && tick === 0) {
      seeded.current = null;
      return;
    }
    let live = true;
    setLoading(true);
    setError("");
    const visible = new URLSearchParams(query);
    visible.delete("city");
    visible.delete("adult");
    if (visible.get("preset") === "upcoming") visible.delete("preset");
    window.history.replaceState(null, "", "/events" + (visible.toString() ? "?" + visible : ""));
    api<{ items: EventCardT[]; nextCursor: string | null; total: number | null }>("events?" + query)
      .then((r) => {
        if (!live) return;
        setItems(r.items);
        setCursor(r.nextCursor);
        setTotal(r.total);
      })
      .catch((e) => live && setError((e as Error).message))
      .finally(() => live && setLoading(false));
    api<{ category: Record<string, number>; genre: Record<string, number> }>("events/facets?" + query)
      .then((r) => live && setFacets(r))
      .catch(() => live && setFacets(null));
    return () => {
      live = false;
    };
  }, [query, tick]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
    if (!city) return setPopular([]);
    if (seedPopular && city.slug === seedCity?.slug && !adult) return; // server-rendered already
    api<{ items: EventCardT[] }>(popularPath(city.slug, adult))
      .then((r) => setPopular(r.items.filter((e) => e.counts.going + e.counts.interested > 0)))
      .catch(() => setPopular([]));
  }, [city, adult]);

  const countFor = useCallback(
    (patch: Partial<F>) => api<{ total: number | null }>("events?limit=1&" + build({ ...f, ...patch })).then((r) => r.total ?? 0),
    [build, f],
  );

  const loadMore = async () => {
    if (!cursor || more || loading) return;
    setMore(true);
    try {
      const r = await api<{ items: EventCardT[]; nextCursor: string | null }>(`events?${query}&cursor=${encodeURIComponent(cursor)}`);
      setItems(current => {
        const seen = new Set(current.map(item => item.id));
        return [...current, ...r.items.filter(item => !seen.has(item.id))];
      });
      setCursor(r.nextCursor);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMore(false);
    }
  };
  const set = (patch: Partial<F>) => setF((x) => ({ ...x, ...patch }));
  const cityPicker = useRef<HTMLSpanElement>(null);
  // "Near centre" needs a city: without one the tab opens the city picker instead of sitting there disabled.
  const chooseCityFirst = () => cityPicker.current?.querySelector<HTMLButtonElement>("button")?.click();
  const reset = () => setF({ q: "", preset: "upcoming", category: [], genre: [], free: false, priceMax: "", sort: "date", radiusKm: "", from: "", to: "" });
  const dateLabel = PRESETS.find(([k]) => k === f.preset)?.[1] ?? "Date";
  const moreCount = f.genre.length + (f.priceMax ? 1 : 0) + (f.radiusKm ? 1 : 0) + (f.sort !== "date" ? 1 : 0);
  const plain = f.preset === "upcoming" && !f.q && !f.free && !f.category.length && !moreCount;
  // One big picture first: what most people want to go to here. It stays out of the list below.
  const lead = plain && view === "grid" ? popular[0] : undefined;
  const shown = lead ? items.filter((e) => e.id !== lead.id) : items;
  const types = EVENT_CATEGORIES.filter(([v]) => f.category.includes(v) || (facets?.category[v] ?? 0) > 0);
  const toggleType = (v: string) => set({ category: f.category.includes(v) ? f.category.filter((x) => x !== v) : [...f.category, v] });

  return (
    <div className="ev-page">
      <header className="evj-head">
        <h1>{city ? `Events in ${city.name}` : "Events in every city"}</h1>
        {!city && (
          <span ref={cityPicker} className="ev-citypick">
            <CitySelector />
          </span>
        )}
        <nav className="evj-make" aria-label="Event shortcuts">
          <Link className="mdp-btn mdp-primary" href="/events/new" onClick={(ev) => { if (!me) { ev.preventDefault(); gate({ action: "create", title: "Sign up to create an event", payload: { kind: "nav", href: "/events/new" } }); } }}>
            <CalendarPlus size={18} aria-hidden /> Create new event
          </Link>
          <Link className="mdp-btn" href="/events/import" onClick={(ev) => { if (!me) { ev.preventDefault(); gate({ action: "create", title: "Sign up to add many events", payload: { kind: "nav", href: "/events/import" } }); } }}>
            <FileUp size={18} aria-hidden /> Add many events
          </Link>
          {/* On phones and in the section menu these two are already one tap away. */}
          {me && (
            <>
              <Link className="mdp-btn evj-wide" href="/events/tickets">
                <Ticket size={18} aria-hidden /> Your events
              </Link>
              <Link className="mdp-btn evj-wide" href="/events/calendar">
                <CalendarDays size={18} aria-hidden /> Calendar
              </Link>
            </>
          )}
        </nav>
      </header>
      <div className="ev-columns">
      <div className="ev-main-col">

      <div className="evj-find">
        <form
          className="evj-search"
          role="search"
          aria-label="Events"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: qInput.trim() });
          }}
        >
          <Search size={20} aria-hidden />
          <input name="q" type="search" aria-label="Search events" placeholder="Event, place or artist" value={qInput} onChange={(e) => { setQInput(e.target.value); if (!e.target.value) set({ q: "" }); }} maxLength={100} />
          <button type="submit">Search</button>
        </form>
        <div className="evj-row" role="group" aria-label="When">
          {QUICK_DATES.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={f.preset === k} onClick={() => set({ preset: k, from: "", to: "" })}>
              {l}
            </button>
          ))}
          <button type="button" aria-haspopup="dialog" aria-pressed={!QUICK_DATES.some(([k]) => k === f.preset)} onClick={() => setSheet("date")}>
            {QUICK_DATES.some(([k]) => k === f.preset) || f.preset === "custom" ? "Pick dates" : dateLabel}
          </button>
          <i aria-hidden />
          <button type="button" aria-pressed={f.free} onClick={() => set({ free: !f.free })}>
            Free
          </button>
          <button type="button" aria-pressed={f.sort === "popularity"} onClick={() => set({ sort: f.sort === "popularity" ? "date" : "popularity" })}>
            Popular
          </button>
          <button
            type="button"
            aria-pressed={f.sort === "distance"}
            aria-haspopup={city ? undefined : "dialog"}
            title={city ? undefined : "Choose a city to sort by distance"}
            onClick={() => (city ? set({ sort: f.sort === "distance" ? "date" : "distance" }) : chooseCityFirst())}
          >
            Near centre
          </button>
          <button type="button" aria-haspopup="dialog" aria-pressed={moreCount > 0} onClick={() => setSheet("more")}>
            <SlidersHorizontal size={17} aria-hidden /> More filters{moreCount ? ` · ${moreCount}` : ""}
          </button>
        </div>
        {types.length > 0 && (
          <div className="evj-row evj-types" role="group" aria-label="What">
            {types.map(([v, l], i) => (
              <button key={v} type="button" data-hue={i % 6} aria-pressed={f.category.includes(v)} onClick={() => toggleType(v)}>
                {l} {facets?.category[v] ? <small>{facets.category[v]}</small> : null}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="evj-count">
      <p className="ev-count" aria-live="polite">
        {/* LIVE-009: always say which window the number covers ("all upcoming" here, "next 30 days" on Discover). */}
        {loading ? "Counting…" : total !== null ? `${new Intl.NumberFormat("en-GB").format(total)} event${total === 1 ? "" : "s"} · ${f.preset === "upcoming" ? "all upcoming" : f.preset === "custom" ? "selected dates" : dateLabel.toLowerCase()}${city ? ` in ${city.name}` : " in every city"}` : ""}
      </p>
        {!plain && (
          <button type="button" className="evj-clear" onClick={() => { setQInput(""); reset(); }}>
            Clear filters
          </button>
        )}
        <AdultToggle signedIn={!!me} on={adult} set={setAdult} />
        <div className="ev-viewtoggle" role="group" aria-label="View">
          <button aria-pressed={view === "rows"} aria-label="List view" onClick={() => setView("rows")}>
            <List size={18} />
          </button>
          <button aria-pressed={view === "grid"} aria-label="Grid view" onClick={() => setView("grid")}>
            <LayoutGrid size={18} />
          </button>
        </div>
      </div>

      {lead && !loading && (
        <Link className="evj-lead" href={`/events/${lead.slug}${lead.isAdult && adult ? "?adult=1" : ""}`}>
          <RemoteImg src={wideCover(eventCover(lead).src)} alt="" fill sizes="(max-width: 900px) 100vw, 900px" preload />
          <em>Popular in {city?.name}</em>
          <time dateTime={lead.startsAt} suppressHydrationWarning>{whenText(lead.startsAt, lead.timezone)}</time>
          <strong>{lead.title}</strong>
          <span>{[lead.venueName || lead.city?.name, priceText(lead)].filter(Boolean).join(" · ")}</span>
          <b>
            See event <ArrowRight size={18} aria-hidden />
          </b>
        </Link>
      )}

      {error && <ErrorBox error={error} retry={() => setTick((t) => t + 1)} />}
      {loading ? (
        <Loading label="Loading events" />
      ) : items.length === 0 && !error ? (
        <Empty art="search" title="No events match these filters">
          <p>Try another day or type, or be the first to put something on.</p>
          <p className="ev-actions ev-center">
            <button className="mdp-btn" onClick={() => { setQInput(""); reset(); }}>
              Reset filters
            </button>
            {f.preset !== "upcoming" && (
              <button className="mdp-btn" onClick={() => set({ preset: "upcoming" })}>
                Expand the date range
              </button>
            )}
            <Link className="mdp-btn mdp-primary" href="/events/new" onClick={(ev) => { if (!me) { ev.preventDefault(); gate({ action: "create", title: "Sign up to create an event", payload: { kind: "nav", href: "/events/new" } }); } }}>
              Create an event
            </Link>
          </p>
        </Empty>
      ) : view === "rows" ? (
        <DayGroupedList items={items} signedIn={!!me} adult={adult} />
      ) : (
        <div className="mdp-grid">
          {shown.map((e) => (
            <EventCard key={e.id} e={e} adult={adult} />
          ))}
        </div>
      )}
      {cursor && !loading && (
        <div className="ev-more">
          <button className="mdp-btn" onClick={loadMore} disabled={more}>
            {more ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
      </div>
      <ExploreRail />
      </div>

      {sheet === "genre" && (
        <FilterSheet
          title="Genres"
          options={MUSIC_GENRES.map((g) => ({ value: g, label: genreLabel(g), count: facets?.genre[g] ?? 0 }))}
          selected={f.genre}
          onApply={(genre) => set({ genre })}
          onClose={() => setSheet(null)}
          countFor={(genre) => countFor({ genre })}
        />
      )}
      {sheet === "date" && <DateSheet f={f} onApply={(p) => set(p)} onClose={() => setSheet(null)} countFor={countFor} />}
      {sheet === "more" && (
        <FilterSheet title="More filters" options={[]} selected={[]} onApply={() => {}} onClose={() => setSheet(null)}>
          <div className="mdp-form">
            <button type="button" className="mdp-btn" onClick={() => setSheet("genre")}>
              Music genres{f.genre.length ? ` · ${f.genre.length}` : ""}
            </button>
            <label>
              Maximum price (in the event&apos;s currency)
              <input name="priceMax" type="number" min={0} inputMode="decimal" placeholder="Any" value={f.priceMax} onChange={(e) => set({ priceMax: e.target.value })} />
            </label>
            <label>
              Distance from the city centre
              <select name="radiusKm" value={f.radiusKm} disabled={!city} onChange={(e) => set({ radiusKm: e.target.value, sort: "distance" })}>
                <option value="">50 km</option>
                {[2, 5, 10, 25].map((k) => (
                  <option key={k} value={k}>
                    {k} km
                  </option>
                ))}
              </select>
            </label>
          </div>
        </FilterSheet>
      )}
    </div>
  );
}

function DateSheet({ f, onApply, onClose, countFor }: { f: F; onApply: (p: Partial<F>) => void; onClose: () => void; countFor: (p: Partial<F>) => Promise<number> }) {
  const [d, setD] = useState({ preset: f.preset, from: f.from, to: f.to });
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => countFor(d).then((x) => live && setN(x)).catch(() => {}), 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [d, countFor]);
  return (
    <Modal open onClose={onClose} title="Date">
      <div className="fs-panel">
        <div className="mdp-chips" role="group" aria-label="Date presets">
          {PRESETS.map(([k, l]) => (
            <button key={k} className="mdp-chip" aria-pressed={d.preset === k} onClick={() => setD({ ...d, preset: k })}>
              {l}
            </button>
          ))}
        </div>
        {d.preset === "custom" && (
          <div className="mdp-form">
            <label>
              From
              <input name="from" type="date" value={d.from} onChange={(e) => setD({ ...d, from: e.target.value })} />
            </label>
            <label>
              To
              <input name="to" type="date" value={d.to} min={d.from || undefined} onChange={(e) => setD({ ...d, to: e.target.value })} />
            </label>
          </div>
        )}
        <footer className="fs-foot">
          <button className="mdp-btn" disabled={d.preset === "upcoming"} onClick={() => setD({ preset: "upcoming", from: "", to: "" })}>
            Reset
          </button>
          <button
            className="mdp-btn mdp-primary"
            onClick={() => {
              onApply(d);
              onClose();
            }}
          >
            {n === null ? "Show results" : `Show ${n} result${n === 1 ? "" : "s"}`}
          </button>
        </footer>
      </div>
    </Modal>
  );
}
