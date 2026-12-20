"use client";
// Top-bar widgets shared by every module: city selector (persisted per browser) and the Create menu.
import { GateButton } from "@/components/auth-gate";
import { useEffect, useState } from "react";
import { Dropdown } from "@/components/ui/dropdown";
import { Modal } from "@/components/ui/modal";
import { MapPin, Plus, CalendarPlus, Handshake, UsersRound, PenSquare, Clock3 } from "lucide-react";
import { api } from "@/lib/client";
import { usePrefetchCity } from "./prefetch";

export type CityChoice = { slug: string; name: string; countryCode: string; lat: number; lng: number; timezone: string };
const KEY = "mdp_city";

export function readCity(): CityChoice | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
export function writeCity(c: CityChoice) {
  localStorage.setItem(KEY, JSON.stringify(c));
  document.cookie = `${KEY}=${encodeURIComponent(c.slug)}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new CustomEvent("mdp:city", { detail: c }));
}
/** Hook: current city, updated live when the selector changes. */
export function useCity() {
  // Start from the city the server rendered with (mdp_city cookie), so hydration matches and nothing re-renders.
  const seed = usePrefetchCity();
  const [city, setCity] = useState<CityChoice | null>(seed);
  useEffect(() => {
    // Read client-only storage after hydration (SSR has no localStorage); keep the seed object when it is the same city.
    const stored = readCity();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCity((cur) => (!stored || cur?.slug === stored.slug ? cur : stored));
    const on = (e: Event) => setCity((e as CustomEvent<CityChoice>).detail);
    // Another tab changed the city: follow it, so the selector and the page never name two different cities.
    const onStorage = (e: StorageEvent) => e.key === KEY && setCity(readCity() ?? seed);
    window.addEventListener("mdp:city", on);
    window.addEventListener("storage", onStorage);
    // A ?city=<slug> link (shared URLs, SEO) overrides the stored choice.
    const want = new URLSearchParams(window.location.search).get("city");
    if (want && want !== readCity()?.slug) {
      fetch(`/api/cities/${encodeURIComponent(want)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((c) => c && writeCity({ slug: c.slug, name: c.name, countryCode: c.countryCode, lat: c.lat, lng: c.lng, timezone: c.timezone }))
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("mdp:city", on);
      window.removeEventListener("storage", onStorage);
    };
  }, [seed]);
  return city;
}

/**
 * Members who never used the selector in this browser start with the home city from their profile, instead of being
 * asked for a city they already gave us. An explicit choice (or a ?city= link) always wins.
 */
export function useHomeCityDefault(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn || readCity() || new URLSearchParams(window.location.search).get("city")) return;
    api<{ homeCity: CityChoice | null }>("profile/me")
      .then((p) => p.homeCity && !readCity() && writeCity(p.homeCity))
      .catch(() => {}); // the selector still works by hand
  }, [signedIn]);
}

// LIVE-011: a detail page (an event in Nantes while the visitor browses Berlin) shows its own city in the chip.
// Display only: the stored choice is untouched and the selector still changes it.
let pageCity: string | null = null;
export function setPageCity(name: string | null) {
  pageCity = name;
  window.dispatchEvent(new CustomEvent("mdp:page-city", { detail: name }));
}
function usePageCity() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- picks up a value set before this mounted
    setName(pageCity);
    const on = (e: Event) => setName((e as CustomEvent<string | null>).detail);
    window.addEventListener("mdp:page-city", on);
    return () => window.removeEventListener("mdp:page-city", on);
  }, []);
  return name;
}

export function CitySelector() {
  const city = useCity();
  const shownCity = usePageCity() ?? city?.name ?? null;
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [results, setResults] = useState<CityChoice[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(() => {
      setLoading(true);
      api<CityChoice[]>("cities?q=" + encodeURIComponent(query) + "&limit=12")
        .then((r) => {
          if (!live) return;
          setResults(r);
          setError("");
        })
        .catch((e) => live && setError((e as Error).message))
        .finally(() => live && setLoading(false));
    }, 180);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, query]);
  return (
    <div className="mdp-city">
      <button className="mdp-city-trigger" aria-expanded={open} aria-haspopup="dialog" aria-label={shownCity ? `City: ${shownCity}. Change city` : "Choose city"} onClick={() => setOpen(!open)}>
        <MapPin size={16} />
        <span>{shownCity ?? "Choose city"}</span>
      </button>
      {open && (
        <Modal open title="Choose your city" onClose={() => setOpen(false)}>
          <div className="mdp-city-pop">
            <input data-autofocus aria-label="Search cities" placeholder="Search any city worldwide" value={query} onChange={(e) => setQuery(e.target.value)} />
            {error && <p role="alert">{error}</p>}
            <ul role="listbox" aria-label="Cities">
              {results.map((c) => (
                <li key={c.slug}>
                  <button
                    role="option"
                    aria-selected={city?.slug === c.slug}
                    onClick={() => {
                      writeCity(c);
                      setOpen(false);
                    }}
                  >
                    <MapPin size={14} /> {c.name} <small>{c.countryCode}</small>
                  </button>
                </li>
              ))}
              {!error && loading && results.length === 0 && <li className="mdp-muted">Loading cities…</li>}
              {!error && !loading && results.length === 0 && (
                <li className="mdp-muted">{query.trim() ? `No cities match "${query.trim()}". Try another spelling.` : "No cities found."}</li>
              )}
            </ul>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function CreateMenu({ isCreator, signedIn }: { isCreator: boolean; signedIn: boolean }) {
  if (!signedIn)
    return (
      <GateButton action="create" title="Sign up to create events, outings and posts" className="mdp-round mdp-compose-shortcut">
        <Plus size={22} aria-hidden="true" />
        <span className="sr-only">Create</span>
      </GateButton>
    );
  const items: [string, string, typeof Plus][] = [
    ["Post", isCreator ? "/creator/posts/new" : "/creator/settings", PenSquare],
    ["Story", "/home#stories", Clock3],
    ["Event", "/events/new", CalendarPlus],
    ["Outing (go together)", "/go-together/new", Handshake],
    ["Community", "/communities/new", UsersRound],
  ];
  return (
    <Dropdown
      trigger={(props) => (
        <button {...props} className="mdp-round mdp-compose-shortcut" aria-label="Create">
          <Plus size={22} aria-hidden="true" />
        </button>
      )}
      items={items.map(([label, href, Icon]) => ({ label, href, icon: <Icon size={18} /> }))}
    />
  );
}
