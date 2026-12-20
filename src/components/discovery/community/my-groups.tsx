"use client";
import { Briefcase, Crown, MapPin, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { PROFESSIONAL_CATEGORIES, interestLabel } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "../router";
import { MessageButton } from "../message-button";
import { useCity } from "../shell-widgets";
import { Empty, ErrorBox, SignInPrompt, Skeleton, type UserCard, label, useApi } from "../soc-ui";
import { type Community, type EventLite } from "./types";
import { CommunityCard } from "./discover";
import { EventList } from "./events";

export function MyGroups({ me }: { me: ModuleProps["me"] }) {
  const { data, error, loading, reload } = useApi<{ items: Community[] }>(
    me ? "communities/mine" : null,
  );
  const city = useCity();
  const none = !!data && !data.items.length;
  const nearby = useApi<{ items: Community[] }>(none && city ? `communities?city=${encodeURIComponent(city.slug)}` : null);
  const ideas = nearby.data?.items.slice(0, 4) ?? [];
  if (!me) return <SignInPrompt what="see your groups" headingLevel={1} />;
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <div><span className="mdp-kicker">Your communities</span><h1>My groups</h1><p>Keep up with the conversations, events and people in your groups.</p></div>
        <div className="soc-row">
          <Link className="mdp-btn" href="/communities">
            Discover
          </Link>
          <Link className="mdp-btn mdp-primary" href="/communities/new">
            Create
          </Link>
        </div>
      </header>
      {loading ? (
        <Skeleton />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <>
          <Empty art="people" title="You have not joined a community yet">
            Join one to see its posts, events and chat here. <Link href="/communities">Discover communities</Link> or <Link href="/communities/new">start your own</Link>.
          </Empty>
          {ideas.length > 0 && (
            <section className="groups-content" aria-labelledby="near-h">
              <div className="soc-section-title">
                <h2 id="near-h">Communities in {city?.name}</h2>
                <Link href="/communities">See all</Link>
              </div>
              <div className="mdp-grid">
                {ideas.map((c) => (
                  <CommunityCard key={c.id} c={c} />
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <section className="groups-stats" aria-label="Your group overview">
            <div><span className="groups-stat-icon groups-stat-blue" aria-hidden="true"><UsersRound size={20} /></span><span><b>{data.items.length}</b><small>Groups you joined</small></span></div>
            <div><span className="groups-stat-icon groups-stat-green" aria-hidden="true"><Crown size={20} /></span><span><b>{data.items.filter((c) => c.myRole === "OWNER").length}</b><small>Groups you lead</small></span></div>
            <div><span className="groups-stat-icon groups-stat-pink" aria-hidden="true"><MapPin size={20} /></span><span><b>{new Set(data.items.map((c) => c.city?.slug ?? "online")).size}</b><small>Cities and online</small></span></div>
          </section>
          <section className="groups-content"><div className="soc-section-title"><h2>Your groups</h2><span>Open a group to see its latest activity</span></div><div className="mdp-grid">{data.items.map((c) => <CommunityCard key={c.id} c={c} />)}</div></section>
          <aside className="groups-discover"><span className="mdp-kicker">Find your next circle</span><h2>More good things happen together</h2><p>Browse local communities or start one around an interest you care about.</p><Link className="mdp-btn mdp-primary" href="/communities">Explore communities</Link></aside>
        </>
      )}
    </div>
  );
}

const FILTER_HINT = { profession: "e.g. Designer", company: "e.g. a company name", interest: "e.g. climbing" };

export function Networking({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  const [f, setF] = useState({
    profession: "",
    company: "",
    interest: "",
    local: true,
  });
  const [applied, setApplied] = useState(f);
  const [evCat, setEvCat] = useState<string>("networking");
  const p = new URLSearchParams();
  if (applied.profession) p.set("profession", applied.profession);
  if (applied.company) p.set("company", applied.company);
  if (applied.interest) p.set("interest", applied.interest);
  if (applied.local && city) p.set("city", city.slug);
  const people = useApi<{
    items: {
      user: UserCard;
      headline: string;
      profession: string;
      company: string;
      city: { name: string } | null;
      interests: string[];
    }[];
  }>(me ? `social/people?${p}` : null);
  const comms = useApi<{ items: Community[] }>(
    `communities?kind=PROFESSIONAL${city ? `&city=${city.slug}` : ""}`,
  );
  const events = useApi<{ items?: EventLite[] } | EventLite[]>(
    `events?category=${evCat}${city ? `&city=${city.slug}` : ""}`,
  );
  const evItems = Array.isArray(events.data)
    ? events.data
    : (events.data?.items ?? []);
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <div>
          <span className="mdp-kicker">Networking</span>
          <h1>Meet professionals{city ? ` in ${city.name}` : ""}</h1>
          <p className="mdp-muted">
            Only people who chose “List me in the networking directory” appear
            here.
          </p>
        </div>
        <Link className="mdp-btn" href="/go-together/settings">
          My professional profile
        </Link>
      </header>
      <section aria-labelledby="dir-h">
        <h2 id="dir-h">Directory</h2>
        {!me ? (
          <SignInPrompt what="browse the professional directory" />
        ) : (
          <>
            <form
              className="soc-dir-filter mdp-card"
              onSubmit={(e) => {
                e.preventDefault();
                setApplied(f);
              }}
            >
              {(["profession", "company", "interest"] as const).map((k) => (
                <label key={k} className="soc-field">
                  {label(k)}
                  <input
                    className="soc-input"
                    placeholder={FILTER_HINT[k]}
                    value={f[k]}
                    onChange={(e) => setF({ ...f, [k]: e.target.value })}
                  />
                </label>
              ))}
              <label className="soc-check">
                <input
                  type="checkbox"
                  checked={f.local}
                  onChange={(e) => setF({ ...f, local: e.target.checked })}
                />{" "}
                {city ? city.name : "My city"} only
              </label>
              <button className="mdp-btn mdp-primary">Filter</button>
            </form>
            {people.loading ? (
              <Skeleton rows={2} />
            ) : people.error ? (
              <ErrorBox error={people.error} onRetry={people.reload} />
            ) : !people.data?.items.length ? (
              <Empty art="search" title="No one matches yet">
                People appear after opting in from their profile settings.
              </Empty>
            ) : (
              <div className="mdp-grid">
                {people.data.items.map((x) => (
                  <article key={x.user.id} className="mdp-card soc-person">
                    <div className="soc-row">
                      <Avatar user={x.user} />
                      <div>
                        <strong>{x.user.name}</strong>
                        <div className="mdp-muted">
                          {x.headline || `@${x.user.username}`}
                        </div>
                      </div>
                    </div>
                    <ul className="soc-facts">
                      {x.profession && <li><Briefcase size={16} aria-hidden="true" /> {[x.profession, x.company].filter(Boolean).join(" at ")}</li>}
                      {x.city && <li><MapPin size={16} aria-hidden="true" /> {x.city.name}</li>}
                    </ul>
                    {x.interests.length > 0 && (
                      <div className="mdp-chips">
                        {x.interests.map((i) => (
                          <span key={i} className="mdp-badge">
                            {interestLabel(i)}
                          </span>
                        ))}
                      </div>
                    )}
                    <MessageButton userId={x.user.id} name={x.user.name} />
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>
      <section aria-labelledby="pc-h" className="soc-section">
        <h2 id="pc-h">Professional communities</h2>
        {comms.loading ? (
          <Skeleton rows={1} />
        ) : !comms.data?.items.length ? (
          <Empty art="people" title="No professional communities yet">
            <Link href="/communities/new">Create one</Link> and choose
            “Professional network”.
          </Empty>
        ) : (
          <div className="mdp-grid">
            {comms.data.items.map((c) => (
              <CommunityCard key={c.id} c={c} />
            ))}
          </div>
        )}
      </section>
      <section aria-labelledby="pe-h" className="soc-section">
        <h2 id="pe-h">Professional events</h2>
        <div className="mdp-chips" role="group" aria-label="Event category">
          {PROFESSIONAL_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className="mdp-chip"
              aria-pressed={evCat === c}
              onClick={() => setEvCat(c)}
            >
              {label(c)}
            </button>
          ))}
        </div>
        {events.loading ? (
          <Skeleton rows={1} />
        ) : events.error ? (
          <ErrorBox error={events.error} onRetry={events.reload} />
        ) : !evItems.length ? (
          <Empty art="calendar" title="No upcoming events in this category">
            Events arrive from organizer submissions and approved data imports.
          </Empty>
        ) : (
          <EventList items={evItems} />
        )}
      </section>
    </div>
  );
}
