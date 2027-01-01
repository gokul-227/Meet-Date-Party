"use client";
// /organizers, /organizers/:slug, /artists, /artists/:slug.
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import "@/app/place-journey.css";
import { RemoteImg } from "@/components/remote-img";
import { eventCover, wideCover } from "@/lib/media/covers";
import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, ExternalLink, Music2, Search } from "lucide-react";
import { api } from "@/lib/client";
import type { ModuleProps } from "./router";
import { useCity } from "./shell-widgets";
import { JoinCard } from "@/components/auth-gate";
import { ErrorBox, Loading, Status, genreLabel, useApi, whenText, type EventCardT } from "./ev-common";

type OrgPage = {
  organizer: { slug: string; name: string; bio: string; website: string; verified: boolean; city: { slug: string; name: string } | null; source: string };
  canManage: boolean;
  upcoming: EventCardT[];
  past: EventCardT[];
  pastCount: number;
};

/** Big name on the picture of their next event (or a night out when nothing is planned). */
function ProfileHead({ name, kicker, next, verified, children }: { name: string; kicker: string; next?: EventCardT; verified?: boolean; children?: React.ReactNode }) {
  return (
    <header className="evj-lead dsc-city pro-head">
      <RemoteImg src={next ? wideCover(eventCover(next).src) : "/photos/stage-purple-960.avif"} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
      <em>
        {kicker}
        {verified && (
          <>
            {" "}
            <BadgeCheck size={18} aria-label="Verified" />
          </>
        )}
      </em>
      <h1>{name}</h1>
      {children}
    </header>
  );
}

function EventPicture({ e }: { e: EventCardT }) {
  return (
    <Link className="goj-plan" href={`/events/${e.slug}`}>
      <RemoteImg src={eventCover(e).src} fill sizes="(max-width: 600px) 100vw, 400px" />
      {e.status === "CANCELED" && <em>Canceled</em>}
      <time dateTime={e.startsAt} suppressHydrationWarning>
        {whenText(e.startsAt, e.timezone)}
      </time>
      <strong>{e.title}</strong>
      <span>{[e.venueName, e.city?.name].filter(Boolean).join(", ")}</span>
    </Link>
  );
}

function EventSections({ upcoming, past, pastCount }: { upcoming: EventCardT[]; past: EventCardT[]; pastCount?: number }) {
  return (
    <>
      <section className="hm-row" aria-labelledby="up-h">
        <div className="hm-row__head">
          <h2 id="up-h">Coming up</h2>
        </div>
        {upcoming.length ? (
          <div className="goj-plans">
            {upcoming.map((e) => (
              <EventPicture key={e.id} e={e} />
            ))}
          </div>
        ) : (
          <p className="pro-none">
            Nothing announced yet. <Link href="/events">See other events</Link>
          </p>
        )}
      </section>
      {past.length > 0 && (
        <section className="hm-row" aria-labelledby="past-h">
          <div className="hm-row__head">
            <h2 id="past-h">Past nights{pastCount ? ` (${pastCount})` : ""}</h2>
          </div>
          <ul className="hm-rail">
            {past.map((e) => (
              <li key={e.id}>
                <EventPicture e={e} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function OrganizerPage({ slug, me }: ModuleProps & { slug: string }) {
  const { data, error, loading, reload } = useApi<OrgPage>(`organizers/${encodeURIComponent(slug)}`);
  if (loading && !data) return <Loading label="Loading organizer" />;
  if (error || !data) return <ErrorBox error={error || "Organizer not found."} retry={reload} />;
  const o = data.organizer;
  return (
    <div className="ev-page plc">
      <ProfileHead name={o.name} kicker="Organizer" next={data.upcoming[0]} verified={o.verified}>
        <p>{o.bio || (o.city ? `Events in ${o.city.name}` : "")}</p>
        {(o.website || data.canManage) && (
          <div className="mdp-actions">
            {data.canManage && (
              <Link className="mdp-btn mdp-primary" href={`/organizers/${o.slug}/dashboard`}>
                Manage
              </Link>
            )}
            {o.website && (
              <a className="mdp-btn" href={o.website} target="_blank" rel="noopener noreferrer nofollow">
                Website <ExternalLink size={18} aria-hidden />
              </a>
            )}
          </div>
        )}
      </ProfileHead>
      {!me && <JoinCard signedIn={false} />}
      <EventSections upcoming={data.upcoming} past={data.past} pastCount={data.pastCount} />
      <p className="mdp-attribution">{o.source}</p>
    </div>
  );
}

export function ArtistPage({ slug }: ModuleProps & { slug: string }) {
  const { data, error, loading, reload } = useApi<{ artist: { name: string; genres: string[]; bio: string; source: string }; upcoming: EventCardT[]; past: EventCardT[] }>(`artists/${encodeURIComponent(slug)}`);
  if (loading && !data) return <Loading label="Loading artist" />;
  if (error || !data) return <ErrorBox error={error || "Artist not found."} retry={reload} />;
  const a = data.artist;
  return (
    <div className="ev-page plc">
      <ProfileHead name={a.name} kicker="Artist" next={data.upcoming[0]}>
        {a.bio && <p>{a.bio}</p>}
        {a.genres.length > 0 && (
          <div className="mdp-actions">
            {a.genres.map((g) => (
              <Link key={g} className="mdp-btn" href={`/nightlife?genre=${g}`}>
                More {genreLabel(g)}
              </Link>
            ))}
          </div>
        )}
      </ProfileHead>
      <EventSections upcoming={data.upcoming} past={data.past} />
      <p className="mdp-attribution">{a.source}</p>
    </div>
  );
}

export function OrganizersList({ me }: ModuleProps) {
  const city = useCity();
  const { data, error, loading, reload } = useApi<{ slug: string; name: string; verified: boolean; bio: string; upcomingEvents: number }[]>(`organizers${city ? `?city=${city.slug}` : ""}`);
  const mine = useApi<{ id: string; slug: string; name: string }[]>(me ? "organizers?mine=1" : null);
  const [name, setName] = useState(""),
    [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  return (
    <div className="ev-page plc">
      <header className="evj-head">
        <h1>Who puts it on{city ? ` in ${city.name}` : ""}</h1>
      </header>
      {me && (
        <section className="mdp-card pro-mine">
          <h2>{mine.data?.length ? "Your organizer pages" : "Put on events yourself?"}</h2>
          {!!mine.data?.length && (
            <div className="evj-row">
              {mine.data.map((o) => (
                <Link key={o.id} href={`/organizers/${o.slug}/dashboard`}>
                  {o.name}
                </Link>
              ))}
            </div>
          )}
          <form
            className="ev-search"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const r = await api<{ slug: string }>("organizers", { name, city: city?.slug });
                setMsg({ ok: "Created." });
                setName("");
                mine.reload();
                window.location.href = `/organizers/${r.slug}/dashboard`;
              } catch (x) {
                setMsg({ err: (x as Error).message });
              }
            }}
          >
            <input aria-label="New organizer name" placeholder="Name of your club, series or team" required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="mdp-btn mdp-primary">Create page</button>
          </form>
          <Status msg={msg} />
        </section>
      )}
      {error && <ErrorBox error={error} retry={reload} />}
      {loading ? (
        <Loading />
      ) : !data?.length ? (
        <section className="goj-first">
          <h2>Nobody here yet</h2>
          <p>Create an event and your organizer page starts with it.</p>
          <Link className="mdp-btn mdp-primary" href="/events/new">
            Create an event
          </Link>
        </section>
      ) : (
        <ul className="nl-names pro-names">
          {data.map((o) => (
            <li key={o.slug}>
              <Link href={`/organizers/${o.slug}`}>
                <span className="pro-letter" aria-hidden="true">
                  {o.name.slice(0, 1).toUpperCase()}
                </span>
                <strong>
                  {o.name} {o.verified && <BadgeCheck size={18} aria-label="Verified" />}
                </strong>
                <small>{o.upcomingEvents === 1 ? "1 event coming up" : o.upcomingEvents ? `${o.upcomingEvents} events coming up` : "Nothing planned right now"}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ArtistsList(_: ModuleProps) {
  const city = useCity();
  const [q, setQ] = useState("");
  const { data, error, loading, reload } = useApi<{ slug: string; name: string; genres: string[]; events: number }[]>(`artists?limit=80${q ? `&q=${encodeURIComponent(q)}` : city ? `&city=${city.slug}` : ""}`);
  return (
    <div className="ev-page plc">
      <header className="evj-head">
        <h1>Who’s playing{city && !q ? ` in ${city.name}` : ""}</h1>
      </header>
      <div className="evj-search" role="search">
        <Search size={22} aria-hidden />
        <input type="search" aria-label="Search artists" placeholder="Any artist or DJ" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && <ErrorBox error={error} retry={reload} />}
      {loading ? (
        <Loading />
      ) : !data?.length ? (
        <section className="goj-first">
          <h2>{q ? "No artist by that name" : "No line-ups yet"}</h2>
          <p>Artists appear as soon as an event names them.</p>
          <Link className="mdp-btn mdp-primary" href="/nightlife">
            See the nightlife guide
          </Link>
        </section>
      ) : (
        <ul className="nl-names pro-names">
          {data.map((a) => (
            <li key={a.slug}>
              <Link href={`/artists/${a.slug}`}>
                <span className="pro-letter" aria-hidden="true">
                  <Music2 size={28} />
                </span>
                <strong>{a.name}</strong>
                <small>{[a.genres.slice(0, 2).map(genreLabel).join(", "), a.events === 1 ? "1 event" : `${a.events} events`].filter(Boolean).join(", ")}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
