"use client";
// First-run onboarding after sign-up: pick a city (suggested from location headers / time zone), interests (the
// "things to do" topics) and optional dating / go-together opt-ins, then continue to a personalised Home.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Check, Handshake, Heart, MapPin, Search } from "lucide-react";
import { api } from "@/lib/client";
import { trackOnce } from "@/lib/analytics/client";
import { TOPICS } from "@/lib/things-to-do";
import { readCity, writeCity, type CityChoice } from "@/components/discovery/shell-widgets";
import { Button } from "@/components/ui";
import { welcomePreferences, type SavedPreferences } from "./preferences";
import { TopicArt } from "@/components/artwork/scenes";
import "@/app/event-journey.css";
import "./onboarding.css";
import "./welcome.css";

type LiveCity = CityChoice & { week?: number };
/** One party picture per step; the words on it answer what was just picked. */
const PICS = ["/photos/city-lights-960.avif", "/photos/concert-reach-960.avif", "/photos/table-glasses-960.avif"];
const ART: Record<string, string> = { concerts: "MUSIC", nightlife: "NIGHTLIFE", "food-drink": "FOOD", art: "ARTS", sports: "SPORTS", tech: "STARTUP", community: "SOCIAL", singles: "DATING", festivals: "MUSIC", workshops: "DEVELOPER" };
const STEPS = ["Your city", "Your interests", "How you want to meet"];

export function Welcome({ name, next, saved }: { name: string; next: string; saved: SavedPreferences | null }) {
  useEffect(() => trackOnce("onboarding", "onboarding_started", { step: "welcome" }, true), []);
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(0);
  const [step, setStep] = useState(0),
    [city, setCity] = useState<LiveCity | null>(null),
    [popular, setPopular] = useState<LiveCity[]>([]),
    [query, setQuery] = useState(""),
    [results, setResults] = useState<LiveCity[] | null>(null),
    [searchFailed, setSearchFailed] = useState(false),
    [interests, setInterests] = useState(saved?.interests ?? []),
    [dating, setDating] = useState(saved?.intents.includes("DATING") ?? false),
    [companion, setCompanion] = useState(saved?.showInGoTogether ?? false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [cityError, setCityError] = useState("");

  useEffect(() => {
    if (previousStep.current !== step) heading.current?.focus();
    previousStep.current = step;
  }, [step]);

  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const stored = readCity()?.slug ?? "";
    api<{ suggested: LiveCity; popular: LiveCity[] }>(`cities/suggest?tz=${encodeURIComponent(tz)}&stored=${encodeURIComponent(stored)}&limit=12`)
      .then((r) => {
        const suggested = r.suggested;
        setPopular(suggested.week ? [suggested, ...r.popular.filter((c) => c.slug !== suggested.slug)] : r.popular);
      })
      .catch(() => {
        setCityError("We couldn't load city suggestions right now. You can search or skip for now.");
      });
  }, []);
  useEffect(() => {
    if (query.trim().length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      api<LiveCity[]>(`cities?q=${encodeURIComponent(query.trim())}&limit=8`)
        .then((r) => live && setResults(r))
        .catch(() => live && setSearchFailed(true));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query]);

  const toggle = (slug: string) => setInterests((xs) => (xs.includes(slug) ? xs.filter((x) => x !== slug) : [...xs, slug]));
  async function finish() {
    setBusy(true);
    setError("");
    try {
      await api("profile/me", welcomePreferences(city, interests, dating, companion, saved));
      if (city) writeCity({ slug: city.slug, name: city.name, countryCode: city.countryCode, lat: city.lat, lng: city.lng, timezone: city.timezone });
      router.push(next);
      router.refresh();
    } catch (e) {
      setError((e as Error).message || "Could not save. Try again.");
      setBusy(false);
    }
  }
  const searching = query.trim().length >= 2;
  const shown = searching ? results ?? [] : popular;

  return (
    <main className="wel" id="main-content">
      <aside className="wel-pic" aria-hidden="true">
        {PICS.map((src, i) => (
          <Image key={src} src={src} alt="" fill sizes="(max-width: 900px) 100vw, 50vw" unoptimized preload={i === 0} loading={i === 0 ? undefined : "lazy"} className={i === step ? "is-on" : ""} />
        ))}
        <p>{[city ? `See you in ${city.name}.` : "Your city is waiting.", interests.length ? `${interests.length} picked. Nice taste.` : "Music, food, art, sport.", "Nobody has to go alone."][step]}</p>
      </aside>
      <div className="wel-main">
        <div className="wel-top">
          <p className="sr-only" aria-live="polite">
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </p>
          <div className="wel-bar" aria-hidden="true">
            {STEPS.map((s, i) => (
              <span key={s} className={i <= step ? "is-on" : ""} />
            ))}
          </div>
          <Button variant="ghost" disabled={busy} onClick={() => router.push(next)}>
            Skip for now
          </Button>
        </div>
        <section key={step} className="wel-step" aria-labelledby="ob-h">
          {step === 0 && (
            <>
              <h1 id="ob-h" ref={heading} tabIndex={-1}>
                {name ? `Hi ${name.split(" ")[0]}, where` : "Where"} do you go out?
              </h1>
              <div className="evj-search" role="search">
                <Search size={22} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search for a city"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setResults(null);
                    setSearchFailed(false);
                  }}
                  placeholder="Any city in the world"
                  autoComplete="off"
                />
              </div>
              {searching && !shown.length && <p role="status">{searchFailed ? "City search failed. Edit your search to try again." : results ? "No cities found. Try a different spelling." : "Searching…"}</p>}
              {!searching && cityError && <p role="status">{cityError}</p>}
              <div className="wel-cities" role="group" aria-label={searching ? "Matching cities" : "Popular cities"}>
                {/* The chosen city stays in view while searching for another one. */}
                {[...(city && !shown.some((c) => c.slug === city.slug) ? [city] : []), ...shown].map((c) => (
                  <button key={c.slug} type="button" aria-pressed={city?.slug === c.slug} onClick={() => setCity(city?.slug === c.slug ? null : c)}>
                    {city?.slug === c.slug ? <Check size={22} aria-hidden="true" /> : <MapPin size={22} aria-hidden="true" />}
                    <strong>{c.name}</strong>
                    <small>{c.week ? `${c.week} events this week` : c.countryCode}</small>
                  </button>
                ))}
              </div>
              <p className="wel-note">We save the city only, never where you are.</p>
            </>
          )}
          {step === 1 && (
            <>
              <h1 id="ob-h" ref={heading} tabIndex={-1}>
                What are you into?
              </h1>
              {interests.length >= 30 && <p role="status">You have 30 interests. Remove one here or in Settings to add another.</p>}
              <div className="wel-topics" role="group" aria-label="Interests">
                {TOPICS.map((t) => {
                  const on = interests.includes(t.slug);
                  return (
                    <button key={t.slug} type="button" disabled={interests.length >= 30 && !on} aria-pressed={on} onClick={() => toggle(t.slug)}>
                      <TopicArt topic={ART[t.slug] ?? "OTHER"} />
                      {on && <Check size={18} aria-hidden="true" className="wel-tick" />}
                      <strong>{t.label}</strong>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <h1 id="ob-h" ref={heading} tabIndex={-1}>
                Who do you want to meet?
              </h1>
              <label className="wel-opt wel-opt--go">
                <input type="checkbox" disabled={busy} checked={companion} onChange={(e) => setCompanion(e.target.checked)} />
                <Handshake size={34} aria-hidden="true" />
                <strong>Find people to go with</strong>
                <span>Others in your city can invite you along.</span>
              </label>
              <label className="wel-opt wel-opt--date">
                <input type="checkbox" disabled={busy} checked={dating} onChange={(e) => setDating(e.target.checked)} />
                <Heart size={34} aria-hidden="true" />
                <strong>I&apos;m open to dating</strong>
                <span>See singles events. Your dating profile stays separate, 18+.</span>
              </label>
              <p className="wel-note">Both are optional. Change them any time in Settings.</p>
            </>
          )}
        </section>
        {error && (
          <p role="alert" className="ob-error">
            {error}
          </p>
        )}
        <div className="wel-go">
          {step > 0 && (
            <Button variant="ghost" disabled={busy} onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button variant="primary" size="lg" onClick={() => setStep(step + 1)}>
              Continue
            </Button>
          ) : (
            <Button variant="primary" size="lg" onClick={finish} disabled={busy}>
              {busy ? "Saving…" : next === "/home" ? "Show my Home" : "Save and continue"}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
