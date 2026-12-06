"use client";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { PROFESSIONAL_CATEGORIES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "../router";
import { useCity } from "../shell-widgets";
import { Empty, ErrorBox, SignInPrompt, Skeleton, type UserCard, label, useApi } from "../soc-ui";
import { type Community, type EventLite } from "./types";
import { CommunityCard, Discover } from "./discover";
import { EventList } from "./events";

export function MyGroups({ me }: { me: ModuleProps["me"] }) {
  const { data, error, loading, reload } = useApi<{ items: Community[] }>(
    me ? "communities/mine" : null,
  );
  if (!me) return <SignInPrompt what="see your groups" />;
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <h1>My groups</h1>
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
        <Empty title="You haven't joined any groups yet">
          <Link href="/communities">Discover communities</Link> in your city.
        </Empty>
      ) : (
        <div className="mdp-grid">
          {data.items.map((c) => (
            <CommunityCard key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}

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
              className="soc-row soc-search"
              onSubmit={(e) => {
                e.preventDefault();
                setApplied(f);
              }}
            >
              {(["profession", "company", "interest"] as const).map((k) => (
                <label key={k} className="soc-inline">
                  <span className="soc-sr">{label(k)}</span>
                  <input
                    className="soc-input"
                    placeholder={label(k)}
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
              <Empty title="No one matches yet">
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
                          {x.headline ||
                            [x.profession, x.company]
                              .filter(Boolean)
                              .join(" at ")}
                        </div>
                      </div>
                    </div>
                    <div className="mdp-muted soc-small">
                      {[x.profession, x.company, x.city?.name]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    {x.interests.length > 0 && (
                      <div className="mdp-chips">
                        {x.interests.map((i) => (
                          <span key={i} className="mdp-badge">
                            {i}
                          </span>
                        ))}
                      </div>
                    )}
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
          <Empty title="No professional communities yet">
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
          <Empty title="No upcoming events in this category">
            Events arrive from organizer submissions and approved data imports.
          </Empty>
        ) : (
          <EventList items={evItems} />
        )}
      </section>
    </div>
  );
}
