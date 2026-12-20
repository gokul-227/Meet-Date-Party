"use client";
// The interactive part of /ideas/<city>: mood and day filters and "Pick one for us". Everything is computed in the
// browser from the listings the server sent. Nothing is stored; the filters are kept in the URL so a view can be shared.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Dices, MapPin, UsersRound } from "lucide-react";
import { TopicArt } from "@/components/artwork/scenes";
import { AuthGate } from "@/components/auth-gate";
import { ShareButton } from "@/components/share/share-button";
import { filterIdeas, ideasHref, isMood, isWhen, MOODS, planHref, shownListings, WHENS, type Idea, type Mood, type When } from "@/lib/ideas";

export function IdeasBoard({ ideas, city }: { ideas: Idea[]; city: { slug: string; name: string } }) {
  const [mood, setMood] = useState<Mood | null>(null);
  const [when, setWhen] = useState<When>("any");
  const [picked, setPicked] = useState<string | null>(null);

  // The server renders every idea; a shared link's filters apply after hydration.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const m = p.get("mood");
    const w = p.get("when");
    /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from the URL on mount */
    if (isMood(m)) setMood(m);
    if (isWhen(w)) setWhen(w);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const apply = (m: Mood | null, w: When) => {
    setMood(m);
    setWhen(w);
    setPicked(null);
    const p = new URLSearchParams(window.location.search);
    if (m) p.set("mood", m);
    else p.delete("mood");
    if (w === "any") p.delete("when");
    else p.set("when", w);
    const q = p.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (q ? `?${q}` : ""));
  };

  const matching = useMemo(() => filterIdeas(ideas, mood, when), [ideas, mood, when]);
  const shown = picked ? matching.filter((i) => i.id === picked) : matching;
  const pick = () => {
    const others = matching.filter((i) => i.id !== picked);
    const from = others.length ? others : matching;
    if (from.length) setPicked(from[Math.floor(Math.random() * from.length)].id);
  };
  const query = new URLSearchParams({ ...(mood ? { mood } : {}), ...(when !== "any" ? { when } : {}) }).toString();

  return (
    <section className="ideas-board" aria-label={`Ideas in ${city.name}`}>
      <div className="ideas-filters">
        <div className="ideas-filters__row" role="group" aria-label="What kind of plan">
          <button type="button" className="ideas-chip" aria-pressed={!mood} onClick={() => apply(null, when)}>
            All ideas
          </button>
          {MOODS.map((m) => (
            <button key={m.slug} type="button" className="ideas-chip" aria-pressed={mood === m.slug} onClick={() => apply(mood === m.slug ? null : m.slug, when)}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="ideas-filters__row">
          <div className="ideas-when" role="group" aria-label="Which day">
            {WHENS.map((w) => (
              <button key={w.slug} type="button" aria-pressed={when === w.slug} onClick={() => apply(mood, w.slug)}>
                {w.label}
              </button>
            ))}
          </div>
          <button type="button" className="ui-btn ui-btn--primary" onClick={pick} disabled={!matching.length}>
            <Dices size={18} aria-hidden="true" /> {picked ? "Pick another" : "Pick one for us"}
          </button>
          <ShareButton
            className="ui-btn ui-btn--secondary"
            path={ideasHref(city.slug) + (query ? `?${query}` : "")}
            title={`Date and outing ideas in ${city.name}`}
            text={`Which of these should we do in ${city.name}?`}
            label="Share ideas"
          />
        </div>
        <p className="ideas-count" role="status">
          {picked ? (
            <>
              Here is one for you.{" "}
              <button type="button" className="ideas-textbtn" onClick={() => setPicked(null)}>
                Show all {matching.length}
              </button>
            </>
          ) : (
            <>
              {matching.length} {matching.length === 1 ? "idea" : "ideas"}
              {mood ? ` · ${MOODS.find((m) => m.slug === mood)!.hint}` : ""}
            </>
          )}
        </p>
      </div>

      {shown.length ? (
        <ul className="ideas-grid">
          {shown.map((i) => (
            <IdeaCard key={i.id} idea={i} city={city} />
          ))}
        </ul>
      ) : (
        <div className="pk-card ideas-none">
          <p>
            <strong>Nothing fits both filters.</strong> Try any day, or a different kind of plan.
          </p>
          <button type="button" className="ui-btn ui-btn--secondary" onClick={() => apply(null, "any")}>
            Show all ideas
          </button>
        </div>
      )}
    </section>
  );
}

function IdeaCard({ idea, city }: { idea: Idea; city: { slug: string; name: string } }) {
  const listings = shownListings(idea);
  const href = planHref(idea, listings[0], city.slug);
  return (
    <li className="ideas-card" id={`idea-${idea.id}`}>
      <div className="ideas-card__top">
        <span className="ideas-card__art">
          <TopicArt topic={idea.art} />
        </span>
        <h2>{idea.title}</h2>
      </div>
      <p className="ideas-card__blurb">{idea.blurb}</p>
      <ul className="ideas-listings">
        {listings.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>
              <span className={`ideas-listings__ico ideas-listings__ico--${l.type}`} aria-hidden="true">
                {l.type === "event" ? <CalendarDays size={18} /> : <MapPin size={18} />}
              </span>
              <span className="ideas-listings__text">
                <strong>{l.title}</strong>
                <span>{l.detail}</span>
              </span>
              {l.price ? <span className="ideas-price">{l.price}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
      <div className="ideas-card__cta">
        <AuthGate action="go-together" title={`Sign up to plan "${idea.title}" with friends`} payload={{ kind: "nav", href }}>
          <Link className="ui-btn ui-btn--soft ui-btn--block" href={href} aria-label={`Plan this with friends: ${idea.title}`} prefetch={false}>
            <UsersRound size={18} aria-hidden="true" /> Plan this with friends
          </Link>
        </AuthGate>
      </div>
    </li>
  );
}
