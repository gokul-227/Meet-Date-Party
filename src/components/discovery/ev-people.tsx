"use client";
// /organizers, /organizers/:slug, /artists, /artists/:slug.
import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { api } from "@/lib/client";
import type { ModuleProps } from "./router";
import { useCity } from "./shell-widgets";
import { JoinCard } from "@/components/auth-gate";
import { Empty, ErrorBox, EventCard, Loading, Status, genreLabel, useApi, type EventCardT } from "./ev-common";

type OrgPage = {
  organizer: { slug: string; name: string; bio: string; website: string; verified: boolean; city: { slug: string; name: string } | null; source: string };
  canManage: boolean;
  upcoming: EventCardT[];
  past: EventCardT[];
  pastCount: number;
};

function ProfileHead({ name, kicker, children }: { name: string; kicker: string; children?: React.ReactNode }) {
  return (
    <header className="ev-profile">
      <span className="ev-profile-av" aria-hidden>
        {name.slice(0, 1)}
      </span>
      <div>
        <p className="mdp-kicker">{kicker}</p>
        <h1>{name}</h1>
        {children}
      </div>
    </header>
  );
}

function EventSections({ upcoming, past, pastCount }: { upcoming: EventCardT[]; past: EventCardT[]; pastCount?: number }) {
  return (
    <>
      <section aria-labelledby="up-h">
        <h2 id="up-h">Upcoming</h2>
        {upcoming.length ? (
          <div className="mdp-grid">
            {upcoming.map((e) => (
              <EventCard key={e.id} e={e} />
            ))}
          </div>
        ) : (
          <Empty title="No upcoming events" />
        )}
      </section>
      {past.length > 0 && (
        <section aria-labelledby="past-h">
          <h2 id="past-h">Past events{pastCount ? ` (${pastCount})` : ""}</h2>
          <div className="mdp-grid">
            {past.map((e) => (
              <EventCard key={e.id} e={e} />
            ))}
          </div>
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
    <div className="ev-page">
      <ProfileHead name={o.name} kicker="Organizer">
        <p className="ev-badges">
          {o.verified && <span className="mdp-badge">Verified</span>}
          {o.city && <span className="mdp-badge">{o.city.name}</span>}
          <span className="mdp-badge">{o.source}</span>
        </p>
        {o.bio && <p>{o.bio}</p>}
        <p className="ev-actions">
          {o.website && (
            <a className="mdp-btn" href={o.website} target="_blank" rel="noopener noreferrer nofollow">
              Website <ExternalLink size={14} aria-hidden />
            </a>
          )}
          {data.canManage && (
            <Link className="mdp-btn mdp-primary" href={`/organizers/${o.slug}/dashboard`}>
              Dashboard
            </Link>
          )}
        </p>
      </ProfileHead>
      {!me && <JoinCard signedIn={false} />}
      <EventSections upcoming={data.upcoming} past={data.past} pastCount={data.pastCount} />
    </div>
  );
}

export function ArtistPage({ slug }: ModuleProps & { slug: string }) {
  const { data, error, loading, reload } = useApi<{ artist: { name: string; genres: string[]; bio: string; source: string }; upcoming: EventCardT[]; past: EventCardT[] }>(`artists/${encodeURIComponent(slug)}`);
  if (loading && !data) return <Loading label="Loading artist" />;
  if (error || !data) return <ErrorBox error={error || "Artist not found."} retry={reload} />;
  const a = data.artist;
  return (
    <div className="ev-page">
      <ProfileHead name={a.name} kicker="Artist">
        <p className="mdp-chips">
          {a.genres.map((g) => (
            <Link key={g} className="mdp-chip" href={`/nightlife?genre=${g}`}>
              {genreLabel(g)}
            </Link>
          ))}
        </p>
        {a.bio && <p>{a.bio}</p>}
        <p className="mdp-attribution">{a.source}</p>
      </ProfileHead>
      <EventSections upcoming={data.upcoming} past={data.past} />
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
    <div className="ev-page">
      <header className="mdp-page-head">
        <h1>Organizers{city ? ` in ${city.name}` : ""}</h1>
      </header>
      {me && (
        <section className="mdp-card">
          <h2>Your organizer profiles</h2>
          {mine.data?.length ? (
            <ul className="ev-people">
              {mine.data.map((o) => (
                <li key={o.id}>
                  <Link href={`/organizers/${o.slug}/dashboard`}>{o.name}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mdp-muted">You have no organizer profiles yet.</p>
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
            <input aria-label="New organizer name" placeholder="New organizer name" required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="mdp-btn mdp-primary">Create</button>
          </form>
          <Status msg={msg} />
        </section>
      )}
      {error && <ErrorBox error={error} retry={reload} />}
      {loading ? (
        <Loading />
      ) : !data?.length ? (
        <Empty title="No organizers yet">
          <p>Organizer profiles are created by people who publish events, or imported with attributed event data.</p>
        </Empty>
      ) : (
        <ul className="ev-dirlist">
          {data.map((o) => (
            <li key={o.slug} className="mdp-card">
              <Link href={`/organizers/${o.slug}`}>
                <strong>{o.name}</strong>
              </Link>
              {o.verified && <span className="mdp-badge">Verified</span>}
              <span className="mdp-muted">{o.upcomingEvents} upcoming</span>
              {o.bio && <p className="mdp-muted">{o.bio.slice(0, 140)}</p>}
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
    <div className="ev-page">
      <header className="mdp-page-head">
        <h1>Artists{city && !q ? ` playing in ${city.name}` : ""}</h1>
        <input className="ev-inline-search" aria-label="Search artists" placeholder="Search all artists" value={q} onChange={(e) => setQ(e.target.value)} />
      </header>
      {error && <ErrorBox error={error} retry={reload} />}
      {loading ? (
        <Loading />
      ) : !data?.length ? (
        <Empty title="No artists found">
          <p>Artists are added from event line-ups submitted by organizers or imported from attributed sources.</p>
        </Empty>
      ) : (
        <ul className="ev-dirlist">
          {data.map((a) => (
            <li key={a.slug} className="mdp-card">
              <Link href={`/artists/${a.slug}`}>
                <strong>{a.name}</strong>
              </Link>
              <span className="mdp-muted">
                {a.genres.slice(0, 3).map(genreLabel).join(", ")} · {a.events} events
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
