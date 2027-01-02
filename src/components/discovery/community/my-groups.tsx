"use client";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  UserRoundPlus,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { PersonLink } from "@/components/people/person-link";
import { RemoteImg } from "@/components/remote-img";
import {
  PROFESSIONAL_CATEGORIES,
  interestLabel,
} from "@/lib/discovery/taxonomy";
import { communityCover, eventCover } from "@/lib/media/covers";
import { isOfficial, memberText } from "@/lib/official";
import type { ModuleProps } from "../router";
import { MessageButton } from "../message-button";
import { useCity } from "../shell-widgets";
import {
  ErrorBox,
  SignInPrompt,
  Skeleton,
  type UserCard,
  label,
  useApi,
  when,
} from "../soc-ui";
import { type Community, type EventLite } from "./types";

/** A community as a picture: one tap opens it. */
function GroupPicture({ c }: { c: Community }) {
  return (
    <Link className="goj-plan" href={`/communities/${c.slug}`}>
      <RemoteImg
        src={communityCover(c, isOfficial(c.owner)).src}
        fill
        sizes="(max-width: 600px) 100vw, 400px"
      />
      <em>{label(c.category)}</em>
      <strong>{c.name}</strong>
      <span>
        {[memberText(c.memberCount), c.city?.name].filter(Boolean).join(", ")}
      </span>
    </Link>
  );
}

/** One of my groups: the picture, and the two things to come back for (next event, latest post). */
function MyGroup({ c }: { c: Community }) {
  const href = `/communities/${c.slug}`;
  const pending = c.myStatus === "PENDING";
  return (
    <article className="mdp-card grp">
      <Link className="grp__pic" href={href}>
        <RemoteImg
          src={communityCover(c, isOfficial(c.owner)).src}
          fill
          sizes="(max-width: 720px) 100vw, 560px"
        />
        {(pending || c.myRole === "OWNER" || c.myRole === "ADMIN") && (
          <em>
            {pending
              ? "Waiting for approval"
              : c.myRole === "OWNER"
                ? "Yours"
                : "You manage this"}
          </em>
        )}
        <strong>{c.name}</strong>
        <span>
          {[memberText(c.memberCount), c.city?.name].filter(Boolean).join(", ")}
        </span>
      </Link>
      {!pending && (
        <div className="grp__new">
          {!!c.pendingCount && (
            <Link className="grp__ask" href={`${href}?tab=members`}>
              <UserRoundPlus size={22} aria-hidden />
              <b>
                {c.pendingCount === 1
                  ? "1 person wants to join"
                  : `${c.pendingCount} people want to join`}
              </b>
            </Link>
          )}
          {c.nextEvent ? (
            <Link href={`/events/${c.nextEvent.slug}`}>
              <CalendarDays size={22} aria-hidden />
              <span>
                <b>{c.nextEvent.title}</b>
                <small suppressHydrationWarning>
                  {when(c.nextEvent.startsAt, c.nextEvent.timezone)}
                </small>
              </span>
            </Link>
          ) : (
            <Link href={`/events/new?community=${encodeURIComponent(c.slug)}`}>
              <CalendarDays size={22} aria-hidden />
              <b>Plan an event together</b>
            </Link>
          )}
          <Link href={href}>
            <MessageSquare size={22} aria-hidden />
            {c.lastPost ? (
              <span>
                <b>{c.lastPost.author}</b>
                <small>{c.lastPost.body}</small>
              </span>
            ) : (
              <b>Say hello first</b>
            )}
          </Link>
        </div>
      )}
    </article>
  );
}

export function MyGroups({ me }: { me: ModuleProps["me"] }) {
  const { data, error, loading, reload } = useApi<{ items: Community[] }>(
    me ? "communities/mine" : null,
  );
  const city = useCity();
  const nearby = useApi<{ items: Community[] }>(
    me && data
      ? `communities?limit=12${city ? `&city=${encodeURIComponent(city.slug)}` : ""}`
      : null,
  );
  const mine = new Set(data?.items.map((c) => c.id));
  const ideas = (nearby.data?.items ?? [])
    .filter((c) => !mine.has(c.id))
    .slice(0, 6);
  if (!me) return <SignInPrompt what="see your groups" headingLevel={1} />;
  return (
    <div className="goj">
      <header className="evj-head">
        <h1>Your groups</h1>
        <nav className="evj-make" aria-label="Group shortcuts">
          <Link className="mdp-btn mdp-primary" href="/communities/new">
            <Plus size={20} aria-hidden /> Start a group
          </Link>
        </nav>
      </header>
      {loading ? (
        <Skeleton />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <section className="goj-first">
          <h2>Find people who like what you like</h2>
          <p>Join a group and its events, posts and chat wait for you here.</p>
          <Link className="mdp-btn mdp-primary" href="/communities">
            Find a group
          </Link>
        </section>
      ) : (
        <div className="grp-list">
          {data.items.map((c) => (
            <MyGroup key={c.id} c={c} />
          ))}
        </div>
      )}
      {ideas.length > 0 && (
        <section aria-labelledby="near-h">
          <div className="soc-row soc-between">
            <h2 id="near-h">{city ? `More in ${city.name}` : "More groups"}</h2>
            <Link className="soc-link" href="/communities">
              See all
            </Link>
          </div>
          <div className="goj-plans">
            {ideas.map((c) => (
              <GroupPicture key={c.id} c={c} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

type Pro = {
  user: UserCard;
  headline: string;
  profession: string;
  company: string;
  city: { name: string } | null;
  interests: string[];
};

export function Networking({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [local, setLocal] = useState(true);
  const [evCat, setEvCat] = useState<string>("networking");
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (local && city) p.set("city", city.slug);
  const people = useApi<{ items: Pro[] }>(me ? `social/people?${p}` : null);
  const where = city ? `&city=${city.slug}` : "";
  const comms = useApi<{ items: Community[] }>(
    `communities?kind=PROFESSIONAL${where}`,
  );
  const events = useApi<{ items?: EventLite[] } | EventLite[]>(
    `events?category=${evCat}${where}`,
  );
  const evItems = (
    Array.isArray(events.data) ? events.data : (events.data?.items ?? [])
  ).slice(0, 6);
  const found = people.data?.items ?? [];
  return (
    <div className="goj">
      <header className="evj-head">
        <h1>Meet professionals{city && local ? ` in ${city.name}` : ""}</h1>
        {me && (
          <nav className="evj-make pro-me" aria-label="Networking shortcuts">
            <Link className="mdp-btn" href="/go-together/settings">
              My professional profile
            </Link>
          </nav>
        )}
      </header>
      {!me ? (
        <SignInPrompt what="browse the professional directory" />
      ) : (
        <>
          <form
            className="evj-find"
            role="search"
            aria-label="Professionals"
            onSubmit={(e) => {
              e.preventDefault();
              setQ(text.trim());
            }}
          >
            <div className="evj-search">
              <Search size={22} aria-hidden />
              <input
                type="search"
                aria-label="Job, company, interest or name"
                placeholder="Job, company, interest or name"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button className="mdp-btn mdp-primary">Search</button>
            </div>
            {city && (
              <div className="evj-row" role="group" aria-label="Where">
                <button
                  type="button"
                  aria-pressed={local}
                  onClick={() => setLocal(true)}
                >
                  {city.name}
                </button>
                <button
                  type="button"
                  aria-pressed={!local}
                  onClick={() => setLocal(false)}
                >
                  Everywhere
                </button>
              </div>
            )}
          </form>
          <section aria-label="People">
            {people.loading ? (
              <Skeleton rows={2} />
            ) : people.error ? (
              <ErrorBox error={people.error} onRetry={people.reload} />
            ) : !found.length ? (
              <section className="goj-first">
                <h2>
                  {q
                    ? `No one found for “${q}”`
                    : "Be the first people see here"}
                </h2>
                <p>
                  {q
                    ? "Try another word, or look everywhere."
                    : "Only members who choose to be listed appear. Add your job and switch it on."}
                </p>
                {q ? (
                  <button
                    type="button"
                    className="mdp-btn mdp-primary"
                    onClick={() => {
                      setText("");
                      setQ("");
                      setLocal(false);
                    }}
                  >
                    Show everyone
                  </button>
                ) : (
                  <Link
                    className="mdp-btn mdp-primary"
                    href="/go-together/settings"
                  >
                    List me
                  </Link>
                )}
              </section>
            ) : (
              <ul className="pro-list">
                {found.map((x) => (
                  <li key={x.user.id} className="mdp-card pro">
                    <PersonLink
                      user={x.user}
                      onBlocked={people.reload}
                      details={
                        <>
                          {(x.headline || x.profession) && <p>{x.headline || x.profession}</p>}
                          {x.company && <p className="mdp-muted">{x.company}</p>}
                          {x.city && <p className="mdp-muted">{x.city.name}</p>}
                        </>
                      }
                    >
                      <Avatar user={x.user} large />
                      <strong>{x.user.name}</strong>
                    </PersonLink>
                    {(x.headline || x.profession) && (
                      <p>{x.headline || x.profession}</p>
                    )}
                    {x.company && (
                      <small>
                        <BriefcaseBusiness size={17} aria-hidden />{" "}
                        {x.headline && x.profession
                          ? `${x.profession} at ${x.company}`
                          : x.company}
                      </small>
                    )}
                    {x.city && (
                      <small>
                        <MapPin size={17} aria-hidden /> {x.city.name}
                      </small>
                    )}
                    {x.interests.length > 0 && (
                      <div className="mdp-chips">
                        {x.interests.slice(0, 3).map((i) => (
                          <span key={i} className="mdp-badge">
                            {interestLabel(i)}
                          </span>
                        ))}
                      </div>
                    )}
                    <MessageButton userId={x.user.id} name={x.user.name} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      <section aria-labelledby="pe-h">
        <h2 id="pe-h">Where to meet them</h2>
        <div className="evj-row" role="group" aria-label="Event category">
          {PROFESSIONAL_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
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
          <p className="pro-none">
            Nothing planned yet.{" "}
            <Link href="/events/new">
              Host the first one <ArrowRight size={17} aria-hidden />
            </Link>
          </p>
        ) : (
          <div className="goj-plans">
            {evItems.map((e) => (
              <Link key={e.id} className="goj-plan" href={`/events/${e.slug}`}>
                <RemoteImg
                  src={eventCover(e).src}
                  fill
                  sizes="(max-width: 600px) 100vw, 400px"
                />
                <time dateTime={e.startsAt} suppressHydrationWarning>
                  {when(e.startsAt, e.timezone)}
                </time>
                <strong>{e.title}</strong>
                <span>
                  {[e.venueName, e.city?.name].filter(Boolean).join(", ")}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
      {comms.data && (
        <section aria-labelledby="pc-h">
          <h2 id="pc-h">Professional groups</h2>
          {comms.data.items.length ? (
            <div className="goj-plans">
              {comms.data.items.slice(0, 6).map((c) => (
                <GroupPicture key={c.id} c={c} />
              ))}
            </div>
          ) : (
            <p className="pro-none">
              None yet.{" "}
              <Link href="/communities/new">
                Start one <ArrowRight size={17} aria-hidden />
              </Link>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
