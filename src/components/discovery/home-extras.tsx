"use client";
// Home page extras (mounted by the architect on /home): stories bar, people looking to go out tonight in the
// viewer's city and suggested communities. ReactionBar (reaction picker for a post id) is re-exported for the feed.
import "@/app/go-journey.css";
import { RemoteImg } from "@/components/remote-img";
import { communityCover } from "@/lib/media/covers";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { PersonLink } from "@/components/people/person-link";
import { api } from "@/lib/client";
import { memberText } from "@/lib/official";
import { useCity } from "./shell-widgets";
import { CityPrompt } from "./city-prompt";
import { StoriesBar } from "./soc-stories";
import { ReactionBar } from "./communities";
import { OutingCard, type Outing, type Person } from "./go-together";
import { ErrorBox, Skeleton, type UserCard, label, useApi } from "./soc-ui";

export { ReactionBar };

/** Stories bar on its own so Home can place it above the composer. */
export function HomeStories() {
  const [me, setMe] = useState<UserCard | null | undefined>(undefined);
  useEffect(() => {
    api<UserCard | null>("me")
      .then(setMe)
      .catch(() => setMe(null));
  }, []);
  return me ? <StoriesBar me={me} /> : null;
}

export function HomeExtras({ stories = true, communities = true }: { stories?: boolean; communities?: boolean } = {}) {
  const [me, setMe] = useState<UserCard | null | undefined>(undefined);
  useEffect(() => {
    api<UserCard | null>("me")
      .then(setMe)
      .catch(() => setMe(null));
  }, []);
  const city = useCity();
  const gt = useApi<{ tonight: Outing[]; people: Person[] }>(city ? `go-together/city/${city.slug}` : null);
  const comms = useApi<{ items: { id: string; slug: string; name: string; category: string; memberCount: number }[] }>(city ? `communities?city=${city.slug}&limit=4` : "communities?limit=4");
  return (
    <div className="soc-home">
      {stories && me && <StoriesBar me={me} />}
      <section className="hm-row" aria-labelledby="home-tonight">
        <div className="hm-row__head">
          <h2 id="home-tonight">Who’s going out{city ? ` in ${city.name}` : ""}</h2>
          <Link href="/go-together">See all</Link>
        </div>
        {!city ? (
          <CityPrompt path="/go-together">Pick a city to see who’s going out tonight.</CityPrompt>
        ) : gt.loading ? (
          <Skeleton rows={1} />
        ) : gt.error ? (
          <ErrorBox error={gt.error} onRetry={gt.reload} />
        ) : (
          <>
            {me && (gt.data?.people.length ?? 0) > 0 && (
              <ul className="hm-people" aria-label="People looking for company">
                {gt.data!.people.slice(0, 10).map((p) => (
                  <li key={p.user.id}>
                    <PersonLink
                      user={p.user}
                      title={p.reasons.join(", ") || undefined}
                      onBlocked={gt.reload}
                      details={
                        <>
                          {p.headline && <p>{p.headline}</p>}
                          {p.reasons.length > 0 && <p className="mdp-muted">{p.reasons.join(" · ")}</p>}
                          {p.outingId && <Link href={`/outings/${p.outingId}`}>See their plan</Link>}
                        </>
                      }
                    >
                      <Avatar user={p.user} large />
                      {p.user.name.split(" ")[0]}
                    </PersonLink>
                  </li>
                ))}
              </ul>
            )}
            {gt.data?.tonight.length ? (
              <ul className="hm-rail">
                {gt.data.tonight.slice(0, 6).map((o) => (
                  <li key={o.id}>
                    <OutingCard o={o} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="hm-ask">
                <p>
                  <strong>Out tonight?</strong> Post a plan and others can join you.
                </p>
                <Link className="mdp-btn mdp-primary" href="/go-together/new">
                  Make a plan
                </Link>
              </div>
            )}
          </>
        )}
      </section>
      {communities && (
      <section className="mdp-card" aria-labelledby="home-comms">
        <div className="soc-row soc-between">
          <h2 id="home-comms">Suggested communities</h2>
          <Link className="soc-link" href="/communities">
            Discover
          </Link>
        </div>
        {comms.loading ? (
          <Skeleton rows={1} />
        ) : !comms.data?.items.length ? (
          <p className="mdp-muted">
            No communities yet. <Link href="/communities/new">Create the first one</Link>.
          </p>
        ) : (
          <ul className="soc-list">
            {comms.data.items.map((c) => (
              <li key={c.id} className="soc-row soc-line">
                <span className="soc-comm-dot soc-comm-dot--img" aria-hidden="true">
                  <RemoteImg src={communityCover(c).src} width={48} height={48} sizes="48px" />
                </span>
                <Link className="soc-grow" href={`/communities/${c.slug}`}>
                  <strong>{c.name}</strong>
                  <span className="mdp-muted soc-block">
                    {label(c.category)} · {memberText(c.memberCount)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      )}
    </div>
  );
}
