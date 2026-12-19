"use client";
// First-run onboarding after sign-up: pick a city (suggested from location headers / time zone), interests (the
// "things to do" topics) and optional dating / go-together opt-ins, then continue to a personalised Home.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Heart, Handshake, MapPin, Search, CalendarDays, UsersRound, Sparkles } from "lucide-react";
import { api } from "@/lib/client";
import { TOPICS } from "@/lib/things-to-do";
import { readCity, writeCity, type CityChoice } from "@/components/discovery/shell-widgets";
import { Button } from "@/components/ui";
import "./onboarding.css";

type LiveCity = CityChoice & { week?: number };
const STEPS = ["Your city", "Your interests", "How you want to meet"];

export function Welcome({ name, next }: { name: string; next: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0),
    [city, setCity] = useState<LiveCity | null>(null),
    [popular, setPopular] = useState<LiveCity[]>([]),
    [query, setQuery] = useState(""),
    [results, setResults] = useState<LiveCity[]>([]),
    [interests, setInterests] = useState<string[]>([]),
    [dating, setDating] = useState(false),
    [companion, setCompanion] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [cityError, setCityError] = useState("");

  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const stored = readCity()?.slug ?? "";
    api<{ suggested: LiveCity; popular: LiveCity[] }>(`cities/suggest?tz=${encodeURIComponent(tz)}&stored=${encodeURIComponent(stored)}&limit=12`)
      .then((r) => {
        setCity((c) => c ?? r.suggested);
        setPopular(r.popular);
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
        .catch(() => {});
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
      const intents = [...(dating ? ["DATING"] : []), ...(companion ? ["EVENT_COMPANION", "FRIENDS"] : ["FRIENDS"])];
      await api("profile/me", { homeCitySlug: city?.slug ?? null, interests, intents, ...(companion ? { showInGoTogether: true } : {}) });
      if (city) writeCity({ slug: city.slug, name: city.name, countryCode: city.countryCode, lat: city.lat, lng: city.lng, timezone: city.timezone });
      router.push(next);
      router.refresh();
    } catch (e) {
      setError((e as Error).message || "Could not save. Try again.");
      setBusy(false);
    }
  }
  const shown = query.trim().length >= 2 ? results : popular;

  return (
    <main className="ob onboarding-layout" id="main-content">
      <aside className="onboarding-context"><span className="account-tile"><Sparkles size={22}/></span><h2>Make your city yours</h2><p>Choose the places and interests that shape your Home feed.</p><div className="onboarding-art" aria-hidden="true"><svg viewBox="0 0 220 160"><rect x="8" y="8" width="204" height="144" rx="25" fill="#e6efff"/><path d="M38 115 83 63l33 33 46-59 24 31" fill="none" stroke="#31a24c" strokeWidth="9" strokeLinecap="round"/><circle cx="83" cy="63" r="14" fill="#0866ff"/><circle cx="162" cy="37" r="14" fill="#e4405f"/><path d="m112 34 5 10 11 2-8 7 2 11-10-6-9 6 2-11-8-7 11-2z" fill="#ffb928"/></svg></div></aside>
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
            <h1 id="ob-h">Welcome{name ? `, ${name.split(" ")[0]}` : ""}! Where do you go out?</h1>
            <p className="ob-lede">We use your city to show events, places and communities near you. Only the city is saved, never your exact location.</p>
            {city && (
              <p className="ob-picked">
                <MapPin size={18} aria-hidden="true" /> <strong>{city.name}</strong>
                {city.week ? <span className="ob-muted"> · {city.week} events this week</span> : null}
              </p>
            )}
            <label className="ob-search">
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Search for a city</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search another city" autoComplete="off" />
            </label>
            {cityError && (
              <p role="status" className="ob-muted">
                {cityError}
              </p>
            )}
            <div className="ob-chips" role="group" aria-label={query.trim().length >= 2 ? "Matching cities" : "Popular cities"}>
              {shown.map((c) => (
                <button key={c.slug} type="button" className="ob-chip" aria-pressed={city?.slug === c.slug} onClick={() => setCity(c)}>
                  {city?.slug === c.slug && <Check size={16} aria-hidden="true" />}
                  {c.name}
                </button>
              ))}
            </div>
          </section>
        )}
        {step === 1 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h">What are you into?</h1>
            <p className="ob-lede">Pick a few. We use them to put the right events at the top of your Home.</p>
            <div className="ob-chips" role="group" aria-label="Interests">
              {TOPICS.map((t) => (
                <button key={t.slug} type="button" className="ob-chip" aria-pressed={interests.includes(t.slug)} onClick={() => toggle(t.slug)}>
                  {interests.includes(t.slug) && <Check size={16} aria-hidden="true" />}
                  {t.label}
                </button>
              ))}
            </div>
          </section>
        )}
        {step === 2 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h">How do you want to meet people?</h1>
            <p className="ob-lede">Both are optional and you can change them any time in Settings.</p>
            <label className="ob-opt">
              <input type="checkbox" checked={companion} onChange={(e) => setCompanion(e.target.checked)} />
              <Handshake size={22} aria-hidden="true" />
              <span>
                <strong>Find people to go with</strong>
                <span className="ob-muted">Show me in Go Together so others in my city can invite me to events.</span>
              </span>
            </label>
            <label className="ob-opt">
              <input type="checkbox" checked={dating} onChange={(e) => setDating(e.target.checked)} />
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
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                Back
              </Button>
            )}
            <Button variant="ghost" onClick={() => router.push(next)}>
              Skip for now
            </Button>
          </div>
          {step < STEPS.length - 1 ? (
            <Button variant="primary" size="lg" onClick={() => setStep(step + 1)}>
              Continue
            </Button>
          ) : (
            <Button variant="primary" size="lg" onClick={finish} disabled={busy}>
              {busy ? "Saving…" : "Show my Home"}
            </Button>
          )}
        </div>
      </div>
      <aside className="onboarding-context onboarding-benefits"><h2>What you can do</h2><p><CalendarDays/> Find local events and venues</p><p><UsersRound/> Meet people who share your plans</p><p><Heart/> Set your preferences any time</p></aside>
    </main>
  );
}
