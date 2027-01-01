"use client";
// First-run onboarding after sign-up: pick a city (suggested from location headers / time zone), interests (the
// "things to do" topics) and optional dating / go-together opt-ins, then continue to a personalised Home.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Heart, Handshake, MapPin, Search, CalendarDays, UsersRound, Sparkles } from "lucide-react";
import { api } from "@/lib/client";
import { trackOnce } from "@/lib/analytics/client";
import { TOPICS } from "@/lib/things-to-do";
import { readCity, writeCity, type CityChoice } from "@/components/discovery/shell-widgets";
import { Button } from "@/components/ui";
import { welcomePreferences, type SavedPreferences } from "./preferences";
import "./onboarding.css";

type LiveCity = CityChoice & { week?: number };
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
    <main className="ob onboarding-layout" id="main-content">
      <aside className="onboarding-context" aria-label="Your city"><span className="account-tile"><Sparkles size={22}/></span><h2>Make your city yours</h2><p>Choose the places and interests that shape your Home feed.</p></aside>
      <div className="ob-card">
        <p className="ob-step" aria-live="polite">
          Step {step + 1} of {STEPS.length} · {STEPS[step]}
        </p>
        <div className="ob-progress" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s} className={i <= step ? "is-on" : ""} />
          ))}
        </div>
        {step === 0 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" ref={heading} tabIndex={-1}>Welcome{name ? `, ${name.split(" ")[0]}` : ""}! Where do you go out?</h1>
            <p className="ob-lede">Choose a city for local events and communities, or continue without one. Finishing saves a city you pick to your profile, never your exact location. Your saved home city stays unless you pick another here or in Settings.</p>
            {city && (
              <div className="ob-picked">
                <MapPin size={18} aria-hidden="true" /> <strong>{city.name}</strong>
                {city.week ? <span className="ob-muted"> · {city.week} events this week</span> : null}
                <Button variant="ghost" onClick={() => setCity(null)}>Remove city</Button>
              </div>
            )}
            <label className="ob-search">
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Search for a city</span>
              <input value={query} onChange={(e) => {
                setQuery(e.target.value);
                setResults(null);
                setSearchFailed(false);
              }} placeholder="Search another city" autoComplete="off" />
            </label>
            {searching && !shown.length && (
              <p role="status" className="ob-muted">
                {searchFailed ? "City search failed. Edit your search to try again." : results ? "No cities found. Try a different spelling." : "Searching…"}
              </p>
            )}
            {!searching && cityError && (
              <p role="status" className="ob-muted">
                {cityError}
              </p>
            )}
            <div className="ob-chips" role="group" aria-label={searching ? "Matching cities" : "Popular cities"}>
              {shown.map((c) => (
                <button key={c.slug} type="button" className="ob-chip" aria-pressed={city?.slug === c.slug} onClick={() => setCity(city?.slug === c.slug ? null : c)}>
                  {city?.slug === c.slug && <Check size={16} aria-hidden="true" />}
                  {c.name}, {c.countryCode}
                </button>
              ))}
            </div>
          </section>
        )}
        {step === 1 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" ref={heading} tabIndex={-1}>What are you into?</h1>
            <p className="ob-lede">Pick a few. We use them to put the right events at the top of your Home.</p>
            {interests.length >= 30 && <p role="status">You have 30 interests. Remove one here or in Settings to add another.</p>}
            <div className="ob-chips" role="group" aria-label="Interests">
              {TOPICS.map((t) => (
                <button key={t.slug} type="button" className="ob-chip" disabled={interests.length >= 30 && !interests.includes(t.slug)} aria-pressed={interests.includes(t.slug)} onClick={() => toggle(t.slug)}>
                  {interests.includes(t.slug) && <Check size={16} aria-hidden="true" />}
                  {t.label}
                </button>
              ))}
            </div>
          </section>
        )}
        {step === 2 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" ref={heading} tabIndex={-1}>How do you want to meet people?</h1>
            <p className="ob-lede">Both are optional and you can change them any time in Settings.</p>
            <label className="ob-opt">
              <input type="checkbox" disabled={busy} checked={companion} onChange={(e) => setCompanion(e.target.checked)} />
              <Handshake size={22} aria-hidden="true" />
              <span>
                <strong>Find people to go with</strong>
                <span className="ob-muted">Show me in Go Together so others in my city can invite me to events.</span>
              </span>
            </label>
            <label className="ob-opt">
              <input type="checkbox" disabled={busy} checked={dating} onChange={(e) => setDating(e.target.checked)} />
              <Heart size={22} aria-hidden="true" />
              <span>
                <strong>I&apos;m open to dating</strong>
                <span className="ob-muted">Highlight singles events. You set up a separate dating profile only if you want one.</span>
              </span>
            </label>
          </section>
        )}
        {error && (
          <p role="alert" className="ob-error">
            {error}
          </p>
        )}
        <div className="ob-actions">
          <div className="ob-actions__left">
            {step > 0 && (
              <Button variant="ghost" disabled={busy} onClick={() => setStep(step - 1)}>
                Back
              </Button>
            )}
            <Button variant="ghost" disabled={busy} onClick={() => router.push(next)}>
              Skip for now
            </Button>
          </div>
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
      <aside className="onboarding-context onboarding-benefits" aria-label="What you can do"><h2>What you can do</h2><p><CalendarDays/> Find local events and venues</p><p><UsersRound/> Meet people who share your plans</p><p><Heart/> Set your preferences any time</p></aside>
    </main>
  );
}
