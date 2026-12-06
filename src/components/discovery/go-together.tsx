"use client";
// Go Out Together (PART 10): hub, create outing, social profile settings, event companions and outing detail.
import { GateButton } from "@/components/auth-gate";
import { RemoteImg } from "@/components/remote-img";
import { outingCover } from "@/lib/media/covers";
import Link from "next/link";
import { Bookmark, LockKeyhole, MessagesSquare, Moon } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { INTENTS, MUSIC_GENRES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "./router";
import { useCity } from "./shell-widgets";
import { ChatPanel } from "./soc-chat";
import { ModuleLayout } from "./soc-nav";
import {
  Empty,
  ErrorBox,
  OUTING_KIND_LABELS,
  SaveButton,
  SignInPrompt,
  Skeleton,
  type UserCard,
  useAction,
  useApi,
  when,
} from "./soc-ui";
import { useConfirm } from "@/components/ui/confirm-dialog";

export type Outing = {
  id: string;
  kind: string;
  title: string;
  description: string;
  startsAt: string;
  maxSize: number;
  status: string;
  visibility: string;
  host: UserCard;
  city: { slug: string; name: string };
  event: { id: string; slug: string; title: string; startsAt: string } | null;
  venue: { id: string; slug: string; name: string } | null;
  size: number;
  members: { user: UserCard; status: string }[];
  pending: { user: UserCard; status: string; message: string; at: string }[];
  isHost: boolean;
  myStatus: string | null;
  conversationId: string | null;
};
export type Person = {
  user: UserCard;
  headline: string;
  interests: string[];
  intents: string[];
  score: number;
  reasons: string[];
  lookingForCompany?: boolean;
  outingId?: string | null;
};

export function GoTogetherModule(props: ModuleProps) {
  const [head, a, b] = props.segments;
  let body: React.ReactNode;
  if (head === "outings" && a) body = <OutingDetail id={a} me={props.me} />;
  else if (a === "new") body = <NewOuting me={props.me} />;
  else if (a === "settings")
    body = props.me ? (
      <ProfileSettings />
    ) : (
      <SignInPrompt what="edit your social profile" />
    );
  else if (a === "event" && b)
    body = <EventCompanions eventId={b} me={props.me} />;
  else body = <Hub me={props.me} />;
  return (
    <ModuleLayout
      title="Go together"
      active={
        head === "go-together"
          ? "/go-together" + (a && a !== "event" ? "/" + a : "")
          : ""
      }
      items={[
        { href: "/go-together", label: "Tonight & outings", icon: <Moon size={20} /> },
        {
          href: "/go-together/settings",
          label: "Profile & privacy",
          icon: <LockKeyhole size={20} />,
        },
        { href: "/chats", label: "Group chats", icon: <MessagesSquare size={20} /> },
        { href: "/saved", label: "Saved", icon: <Bookmark size={20} /> },
      ]}
      create={{ href: "/go-together/new", label: "Create new outing" }}
      categories={Object.entries(OUTING_KIND_LABELS).map(([k, v]) => ({
        href: `/go-together?kind=${k}`,
        label: v,
      }))}
    >
      {body}
    </ModuleLayout>
  );
}

export function OutingCard({ o }: { o: Outing }) {
  return (
    <Link className="mdp-tile soc-outing" href={`/outings/${o.id}`}>
      <div className="soc-outing-cover" aria-hidden="true">
        <RemoteImg className="soc-outing-img" src={outingCover({ id: o.event?.slug ?? o.id }).src} fill sizes="(max-width: 600px) 100vw, 360px" />
        <span className="soc-date">
          <small>
            {new Date(o.startsAt).toLocaleString(undefined, { month: "short" })}
          </small>
          {new Date(o.startsAt).getDate()}
        </span>
      </div>
      <div className="mdp-tile-body">
        <span className="mdp-kicker">
          {OUTING_KIND_LABELS[o.kind] ?? o.kind}
        </span>
        <strong>{o.title}</strong>
        <span className="mdp-muted">
          {when(o.startsAt)} · {o.city.name}
        </span>
        {o.event && <span className="mdp-muted">For: {o.event.title}</span>}
        <div className="soc-row">
          <Avatar user={o.host} />
          <span>Hosted by {o.host.name}</span>
        </div>
        <div className="soc-row">
          <span
            className={"mdp-badge" + (o.status === "FULL" ? " soc-full" : "")}
          >
            {o.status === "FULL" ? "Full" : `${o.size}/${o.maxSize} going`}
          </span>
          {o.myStatus && (
            <span className="mdp-badge soc-mine-badge">
              {o.myStatus === "HOST" ? "You host" : o.myStatus.toLowerCase()}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function PersonCard({
  p,
  action,
}: {
  p: Person;
  action?: React.ReactNode;
}) {
  return (
    <article className="mdp-card soc-person">
      <div className="soc-row">
        <Avatar user={p.user} />
        <div>
          <strong>{p.user.name}</strong>
          {p.headline && <div className="mdp-muted">{p.headline}</div>}
        </div>
        <span
          className="soc-score"
          title="Compatibility score: shared interests, music, intents and home city"
        >
          {p.score}
          <small>match</small>
        </span>
      </div>
      {p.reasons.length > 0 ? (
        <ul className="soc-reasons" aria-label="Why you match">
          {p.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : (
        <p className="mdp-muted soc-small">
          No shared interests yet. Add interests in your profile settings to
          improve matches.
        </p>
      )}
      {action}
    </article>
  );
}

function Hub({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  const [kind] = useState(
    () => new URLSearchParams(window.location.search).get("kind") ?? "",
  );
  const cityData = useApi<{
    city: { name: string };
    tonight: Outing[];
    weekend: Outing[];
    people: Person[];
  }>(
    city ? `go-together/city/${city.slug}${kind ? `?kind=${kind}` : ""}` : null,
  );
  const mine = useApi<{
    requests: Outing[];
    invites: Outing[];
    incoming: {
      user: UserCard;
      message: string;
      outing: { id: string; title: string };
      at: string;
    }[];
  }>(me ? "go-together/mine" : null);
  const hosting = useApi<{ items: Outing[] }>(me ? "outings/mine" : null);
  const [tab, setTab] = useState<"tonight" | "weekend">("tonight");
  const act = useAction();

  async function respond(
    outingId: string,
    userId: string,
    action: "accept" | "decline",
  ) {
    if (await act.run(`outings/${outingId}/respond`, { userId, action }))
      mine.reload();
  }
  async function invitation(outingId: string, action: "accept" | "decline") {
    if (await act.run(`outings/${outingId}/invitation`, { action })) {
      mine.reload();
      hosting.reload();
    }
  }
  const list = cityData.data?.[tab] ?? [];
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <div>
          <span className="mdp-kicker">Go out together</span>
          <h1>Find people to go out with{city ? ` in ${city.name}` : ""}</h1>
          <p className="mdp-muted">
            Join open outings, or ask someone going to the same event.
            Everything is opt-in, and only your city is ever shared.
          </p>
        </div>
        <div className="soc-row">
          <Link className="mdp-btn" href="/go-together/settings">
            Profile & privacy
          </Link>
          <Link className="mdp-btn mdp-primary" href="/go-together/new">
            Create outing
          </Link>
        </div>
      </header>

      {me &&
        mine.data &&
        (mine.data.incoming.length > 0 || mine.data.invites.length > 0) && (
          <section className="mdp-card" aria-labelledby="gt-inbox">
            <h2 id="gt-inbox">Needs your answer</h2>
            <ErrorBox error={act.error} />
            {mine.data.incoming.map((r) => (
              <div key={r.outing.id + r.user.id} className="soc-row soc-line">
                <Avatar user={r.user} />
                <div className="soc-grow">
                  <strong>{r.user.name}</strong> asked to join{" "}
                  <Link href={`/outings/${r.outing.id}`}>{r.outing.title}</Link>
                  {r.message && <div className="mdp-muted">“{r.message}”</div>}
                </div>
                <button
                  className="mdp-btn mdp-primary"
                  disabled={act.busy}
                  onClick={() => respond(r.outing.id, r.user.id, "accept")}
                >
                  Accept
                </button>
                <button
                  className="mdp-btn"
                  disabled={act.busy}
                  onClick={() => respond(r.outing.id, r.user.id, "decline")}
                >
                  Decline
                </button>
              </div>
            ))}
            {mine.data.invites.map((o) => (
              <div key={o.id} className="soc-row soc-line">
                <Avatar user={o.host} />
                <div className="soc-grow">
                  <strong>{o.host.name}</strong> invited you to{" "}
                  <Link href={`/outings/${o.id}`}>{o.title}</Link> ·{" "}
                  {when(o.startsAt)}
                </div>
                <button
                  className="mdp-btn mdp-primary"
                  disabled={act.busy}
                  onClick={() => invitation(o.id, "accept")}
                >
                  Accept
                </button>
                <button
                  className="mdp-btn"
                  disabled={act.busy}
                  onClick={() => invitation(o.id, "decline")}
                >
                  Decline
                </button>
              </div>
            ))}
          </section>
        )}

      <section aria-labelledby="gt-open">
        <div className="soc-row soc-between">
          <h2 id="gt-open">
            Open outings{kind ? ` · ${OUTING_KIND_LABELS[kind] ?? ""}` : ""}
          </h2>
          <div className="mdp-chips" role="group" aria-label="When">
            {(["tonight", "weekend"] as const).map((t) => (
              <button
                key={t}
                type="button"
                className="mdp-chip"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
              >
                {t === "tonight" ? "Tonight" : "This weekend"}
              </button>
            ))}
          </div>
        </div>
        {!city ? (
          <Empty title="Choose your city">
            Use the city selector at the top to see outings near you.
          </Empty>
        ) : cityData.loading ? (
          <Skeleton />
        ) : cityData.error ? (
          <ErrorBox error={cityData.error} onRetry={cityData.reload} />
        ) : list.length === 0 ? (
          <Empty
            title={`No open outings ${tab === "tonight" ? "tonight" : "this weekend"} in ${city.name} yet`}
          >
            Outings are created by members.{" "}
            <Link href="/go-together/new">Start one</Link> and others can ask to
            join.
          </Empty>
        ) : (
          <div className="mdp-grid">
            {list.map((o) => (
              <OutingCard key={o.id} o={o} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="gt-people" className="soc-section">
        <h2 id="gt-people">
          People looking for company in {city?.name ?? "your city"}
        </h2>
        {!me ? (
          <SignInPrompt what="see people who opted in to go out together" />
        ) : cityData.loading ? (
          <Skeleton rows={2} />
        ) : (cityData.data?.people.length ?? 0) === 0 ? (
          <Empty title="Nobody has opted in here yet">
            People appear here only after turning on “Show me in Go Together”
            and choosing “Someone to go out with”.{" "}
            <Link href="/go-together/settings">Opt in yourself</Link>.
          </Empty>
        ) : (
          <div className="mdp-grid">
            {cityData.data!.people.map((p) => (
              <PersonCard
                key={p.user.id}
                p={p}
                action={
                  <p className="mdp-muted soc-small">
                    Find an event you both like, then use “Find someone to go
                    with” on the event.
                  </p>
                }
              />
            ))}
          </div>
        )}
      </section>

      {me && (
        <section aria-labelledby="gt-mine" className="soc-section">
          <h2 id="gt-mine">My outings and requests</h2>
          {hosting.loading || mine.loading ? (
            <Skeleton rows={2} />
          ) : (hosting.data?.items.length ?? 0) +
              (mine.data?.requests.length ?? 0) ===
            0 ? (
            <Empty title="You have no outings yet">
              Create one, or ask to join an open outing above.
            </Empty>
          ) : (
            <div className="mdp-grid">
              {hosting.data?.items.map((o) => (
                <OutingCard key={o.id} o={o} />
              ))}
              {mine.data?.requests
                .filter((o) => !hosting.data?.items.some((h) => h.id === o.id))
                .map((o) => (
                  <OutingCard key={o.id} o={o} />
                ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function NewOuting({ me }: { me: ModuleProps["me"] }) {
  const [eventId] = useState(() =>
    new URLSearchParams(window.location.search).get("eventId"),
  );
  const ev = useApi<{ event: { title: string; startsAt: string } }>(
    eventId ? `go-together/event/${eventId}` : null,
  );
  if (!me) return <SignInPrompt what="create an outing" />;
  if (eventId && ev.loading) return <Skeleton />;
  if (eventId && !ev.data)
    return (
      <ErrorBox error={ev.error || "Event not found."} onRetry={ev.reload} />
    );
  return <OutingForm eventId={eventId} event={ev.data?.event ?? null} />;
}

function OutingForm({
  eventId,
  event,
}: {
  eventId: string | null;
  event: { title: string; startsAt: string } | null;
}) {
  const city = useCity();
  const act = useAction();
  const [form, setForm] = useState(() => {
    let startsAt = "";
    if (event) {
      const d = new Date(event.startsAt);
      startsAt = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    }
    return {
      kind: event ? "EVENT_COMPANION" : "GROUP_OUTING",
      title: event ? `Going to ${event.title}`.slice(0, 120) : "",
      description: "",
      startsAt,
      maxSize: 4,
      visibility: "PUBLIC",
    };
  });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await act.run<{ id: string }>("outings", {
      ...form,
      startsAt: new Date(form.startsAt).toISOString(),
      citySlug: city?.slug,
      eventId,
    });
    if (r) window.location.href = `/outings/${r.id}`;
  }
  return (
    <section className="mdp-card soc-narrow">
      <h1>Create an outing</h1>
      {event && <p className="mdp-muted">For the event: {event.title}</p>}
      {!eventId && (
        <p className="mdp-muted">
          City:{" "}
          {city?.name ?? "choose a city with the selector at the top first"}
        </p>
      )}
      <form className="mdp-form" onSubmit={submit}>
        <label>
          Type
          <select
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value })}
          >
            {Object.entries(OUTING_KIND_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Title
          <input
            required
            minLength={3}
            maxLength={120}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Drinks before the show"
          />
        </label>
        <label>
          Description
          <textarea
            maxLength={2000}
            rows={4}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="What's the plan? Who would you like to meet?"
          />
        </label>
        <label>
          Starts
          <input
            required
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
          />
        </label>
        <label>
          Group size (including you): {form.maxSize}
          <input
            type="range"
            min={2}
            max={50}
            value={form.maxSize}
            onChange={(e) =>
              setForm({ ...form, maxSize: Number(e.target.value) })
            }
          />
        </label>
        <fieldset className="soc-fieldset">
          <legend>Who can see it</legend>
          <label className="soc-check">
            <input
              type="radio"
              name="vis"
              checked={form.visibility === "PUBLIC"}
              onChange={() => setForm({ ...form, visibility: "PUBLIC" })}
            />{" "}
            Public: anyone can ask to join; you approve each request
          </label>
          <label className="soc-check">
            <input
              type="radio"
              name="vis"
              checked={form.visibility === "INVITE_ONLY"}
              onChange={() => setForm({ ...form, visibility: "INVITE_ONLY" })}
            />{" "}
            Invite only: only people you invite
          </label>
        </fieldset>
        <ErrorBox error={act.error} />
        <button
          className="mdp-btn mdp-primary"
          disabled={act.busy || (!city && !eventId)}
        >
          {act.busy
            ? "Creating…"
            : !city && !eventId
              ? "Choose a city first"
              : "Create outing"}
        </button>
      </form>
    </section>
  );
}

type Profile = {
  bio: string;
  headline: string;
  company: string;
  profession: string;
  homeCity: { slug: string; name: string } | null;
  interests: string[];
  musicGenres: string[];
  intents: string[];
  languages: string[];
  showInGoTogether: boolean;
  showAttendance: boolean;
  openToNetworking: boolean;
};

export function ProfileSettings() {
  const { data, error, loading, reload } = useApi<Profile>("profile/me");
  if (loading) return <Skeleton />;
  if (error || !data)
    return (
      <ErrorBox
        error={error || "Could not load your profile."}
        onRetry={reload}
      />
    );
  return <ProfileForm initial={data} />;
}

function ProfileForm({ initial }: { initial: Profile }) {
  const city = useCity();
  const act = useAction();
  const [p, setP] = useState<Profile>(initial);
  const [saved, setSaved] = useState(false);
  const toggle = (key: "musicGenres" | "intents", v: string) =>
    setP({
      ...p,
      [key]: p[key].includes(v)
        ? p[key].filter((x) => x !== v)
        : [...p[key], v],
    });
  const list = (s: string) =>
    s
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    const { homeCity, ...rest } = p;
    const r = await act.run<Profile>("profile/me", {
      ...rest,
      homeCitySlug: homeCity?.slug ?? null,
    });
    if (r) {
      setP(r);
      setSaved(true);
    }
  }
  return (
    <section className="mdp-card soc-narrow">
      <h1>Social profile & privacy</h1>
      <p className="mdp-muted">
        Used for Go Together matches, communities and networking. We only store
        your home city, never your exact location.
      </p>
      <form className="mdp-form" onSubmit={save}>
        <fieldset className="soc-fieldset">
          <legend>Consent and visibility</legend>
          <label className="soc-check">
            <input
              type="checkbox"
              checked={p.showInGoTogether}
              onChange={(e) =>
                setP({ ...p, showInGoTogether: e.target.checked })
              }
            />{" "}
            Show me in Go Together (people going to the same events or in my
            city can find me)
          </label>
          <label className="soc-check">
            <input
              type="checkbox"
              checked={p.showAttendance}
              onChange={(e) => setP({ ...p, showAttendance: e.target.checked })}
            />{" "}
            Show my event attendance to others by default
          </label>
          <label className="soc-check">
            <input
              type="checkbox"
              checked={p.openToNetworking}
              onChange={(e) =>
                setP({ ...p, openToNetworking: e.target.checked })
              }
            />{" "}
            List me in the professional networking directory
          </label>
        </fieldset>
        <label>
          Headline
          <input
            maxLength={120}
            value={p.headline}
            onChange={(e) => setP({ ...p, headline: e.target.value })}
            placeholder="Techno lover, new in town"
          />
        </label>
        <label>
          Bio
          <textarea
            maxLength={1000}
            rows={3}
            value={p.bio}
            onChange={(e) => setP({ ...p, bio: e.target.value })}
          />
        </label>
        <div className="soc-two">
          <label>
            Profession
            <input
              maxLength={120}
              value={p.profession}
              onChange={(e) => setP({ ...p, profession: e.target.value })}
            />
          </label>
          <label>
            Company
            <input
              maxLength={120}
              value={p.company}
              onChange={(e) => setP({ ...p, company: e.target.value })}
            />
          </label>
        </div>
        <div className="soc-row">
          <span>
            Home city: <strong>{p.homeCity?.name ?? "not set"}</strong>
          </span>
          {city && city.slug !== p.homeCity?.slug && (
            <button
              type="button"
              className="mdp-btn"
              onClick={() =>
                setP({ ...p, homeCity: { slug: city.slug, name: city.name } })
              }
            >
              Use {city.name}
            </button>
          )}
          {p.homeCity && (
            <button
              type="button"
              className="mdp-btn"
              onClick={() => setP({ ...p, homeCity: null })}
            >
              Clear
            </button>
          )}
        </div>
        <fieldset className="soc-fieldset">
          <legend>I’m looking for</legend>
          <div className="mdp-chips">
            {INTENTS.map(([k, v]) => (
              <button
                type="button"
                key={k}
                className="mdp-chip"
                aria-pressed={p.intents.includes(k)}
                onClick={() => toggle("intents", k)}
              >
                {v}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Interests (comma separated)
          <input
            defaultValue={p.interests.join(", ")}
            onBlur={(e) =>
              setP({ ...p, interests: list(e.target.value).slice(0, 30) })
            }
            placeholder="climbing, wine, startups"
          />
        </label>
        <fieldset className="soc-fieldset">
          <legend>Music</legend>
          <div className="mdp-chips">
            {MUSIC_GENRES.map((g) => (
              <button
                type="button"
                key={g}
                className="mdp-chip"
                aria-pressed={p.musicGenres.includes(g)}
                onClick={() => toggle("musicGenres", g)}
              >
                {g}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Languages (comma separated)
          <input
            defaultValue={p.languages.join(", ")}
            onBlur={(e) =>
              setP({ ...p, languages: list(e.target.value).slice(0, 10) })
            }
            placeholder="english, german"
          />
        </label>
        <ErrorBox error={act.error} />
        {saved && (
          <p role="status" className="soc-ok">
            Saved.
          </p>
        )}
        <button className="mdp-btn mdp-primary" disabled={act.busy}>
          {act.busy ? "Saving…" : "Save profile"}
        </button>
      </form>
      <BlockedList />
    </section>
  );
}

function BlockedList() {
  const askConfirm = useConfirm();
  const { data, reload } = useApi<{ items: { user: UserCard }[] }>("blocks");
  const act = useAction();
  const [name, setName] = useState("");
  async function run(username: string, action: "block" | "unblock") {
    if (await act.run("blocks", { username, action })) {
      setName("");
      reload();
    }
  }
  return (
    <section className="soc-section" aria-labelledby="blocked-h">
      <h2 id="blocked-h">Blocked people</h2>
      <p className="mdp-muted">
        Blocked people can’t see you in Go Together, chats or outings, and you
        won’t see them.
      </p>
      <form
        className="soc-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) run(name.trim(), "block");
        }}
      >
        <label className="soc-sr" htmlFor="block-user">
          Username to block
        </label>
        <input
          id="block-user"
          className="soc-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="username"
        />
        <button className="mdp-btn" disabled={act.busy || !name.trim()}>
          Block
        </button>
      </form>
      <ErrorBox error={act.error} />
      {data?.items.length === 0 && (
        <p className="mdp-muted">You haven’t blocked anyone.</p>
      )}
      {data?.items.map((b) => (
        <div key={b.user.id} className="soc-row soc-line">
          <Avatar user={b.user} />
          <span className="soc-grow">
            {b.user.name} <span className="mdp-muted">@{b.user.username}</span>
          </span>
          <button
            className="mdp-btn"
            disabled={act.busy}
            onClick={async () => {
              if (
                await askConfirm({
                  title: `Unblock ${b.user.name}?`,
                  message: "This also unblocks them in Dating.",
                  confirmLabel: "Unblock",
                })
              )
                run(b.user.username, "unblock");
            }}
          >
            Unblock
          </button>
        </div>
      ))}
    </section>
  );
}

function EventCompanions({
  eventId,
  me,
}: {
  eventId: string;
  me: ModuleProps["me"];
}) {
  const { data, error, loading, reload } = useApi<{
    event: { id: string; title: string; slug: string; startsAt: string };
    lookingCount: number;
    people: Person[];
    outings: Outing[];
    me: {
      rsvp: { status: string; lookingForCompany: boolean } | null;
      optedIn: boolean;
    } | null;
  }>(`go-together/event/${eventId}`);
  const act = useAction();
  const [sent, setSent] = useState<Record<string, string>>({});
  if (loading) return <Skeleton />;
  if (error || !data)
    return <ErrorBox error={error || "Event not found."} onRetry={reload} />;
  async function request(userId: string) {
    const r = await act.run<{ outingId: string; status: string }>(
      "go-together/request",
      { eventId, userId },
    );
    if (r) setSent((s) => ({ ...s, [userId]: r.outingId }));
  }
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <div>
          <span className="mdp-kicker">Find someone to go with</span>
          <h1>{data.event.title}</h1>
          <p className="mdp-muted">
            {when(data.event.startsAt)} · {data.lookingCount}{" "}
            {data.lookingCount === 1 ? "person is" : "people are"} looking for
            company · {data.outings.length} open group
            {data.outings.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="soc-row">
          <Link className="mdp-btn" href={`/events/${data.event.slug}`}>
            Event page
          </Link>
          {me && data.me?.rsvp?.status === "GOING" && (
            <button
              className="mdp-btn"
              disabled={act.busy}
              onClick={async () => {
                const r = await act.run<{ conversationId: string }>(
                  `chats/event/${data.event.id}/join`,
                );
                if (r) window.location.href = `/chats/${r.conversationId}`;
              }}
            >
              Event chat
            </button>
          )}
          {me && (
            <Link
              className="mdp-btn mdp-primary"
              href={`/go-together/new?eventId=${data.event.id}`}
            >
              Start a group
            </Link>
          )}
        </div>
      </header>
      {me &&
        data.me &&
        (!data.me.optedIn || !data.me.rsvp?.lookingForCompany) && (
          <div className="mdp-card soc-note">
            To appear here yourself: turn on “Show me in Go Together” in{" "}
            <Link href="/go-together/settings">your profile</Link>, then RSVP to
            the event and tick “looking for company”.
          </div>
        )}
      <ErrorBox error={act.error} />
      <h2>Open groups</h2>
      {data.outings.length === 0 ? (
        <Empty title="No open groups yet">
          Start one and people going to this event can ask to join.
        </Empty>
      ) : (
        <div className="mdp-grid">
          {data.outings.map((o) => (
            <OutingCard key={o.id} o={o} />
          ))}
        </div>
      )}
      <h2>Compatible people</h2>
      {!me ? (
        <SignInPrompt what="see who is looking for company" />
      ) : data.people.length === 0 ? (
        <Empty title="Nobody has opted in for this event yet">
          People appear when they RSVP with “looking for company” and have opted
          in to Go Together.
        </Empty>
      ) : (
        <div className="mdp-grid">
          {data.people.map((p) => (
            <PersonCard
              key={p.user.id}
              p={p}
              action={
                sent[p.user.id] ? (
                  <Link
                    className="mdp-btn"
                    href={`/outings/${sent[p.user.id]}`}
                  >
                    Request sent · view outing
                  </Link>
                ) : (
                  <button
                    className="mdp-btn mdp-primary"
                    disabled={act.busy}
                    onClick={() => request(p.user.id)}
                  >
                    {p.outingId
                      ? "Ask to join their group"
                      : "Ask to go together"}
                  </button>
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OutingDetail({ id, me }: { id: string; me: ModuleProps["me"] }) {
  const askConfirm = useConfirm();
  const { data: o, error, loading, reload } = useApi<Outing>(`outings/${id}`);
  const act = useAction();
  const [message, setMessage] = useState(""),
    [invitee, setInvitee] = useState("");
  if (loading) return <Skeleton />;
  if (error || !o)
    return <ErrorBox error={error || "Outing not found."} onRetry={reload} />;
  const live = o.status === "OPEN" || o.status === "FULL";
  async function go(path: string, data: unknown = {}) {
    if (await act.run(`outings/${id}/${path}`, data)) reload();
  }
  return (
    <div className="soc-page soc-detail">
      <div>
        <section className="mdp-card">
          <span className="mdp-kicker">{OUTING_KIND_LABELS[o.kind]}</span>
          <h1>{o.title}</h1>
          <p className="mdp-muted">
            {when(o.startsAt)} · {o.city.name}
            {o.venue && (
              <>
                {" "}
                · <Link href={`/venues/${o.venue.slug}`}>{o.venue.name}</Link>
              </>
            )}
          </p>
          {o.event && (
            <p>
              For the event{" "}
              <Link href={`/events/${o.event.slug}`}>{o.event.title}</Link>
            </p>
          )}
          {o.description && <p className="soc-pre">{o.description}</p>}
          <div className="soc-row">
            <span className="mdp-badge">
              {o.visibility === "PUBLIC" ? "Public" : "Invite only"}
            </span>
            <span
              className={"mdp-badge" + (o.status === "FULL" ? " soc-full" : "")}
            >
              {o.status === "OPEN"
                ? `${o.size}/${o.maxSize} going`
                : o.status.toLowerCase()}
            </span>
          </div>
          <ErrorBox error={act.error} />
          <div className="soc-actions">
            {!me && (
              <GateButton action="go-together" title={`Sign up to join ${o.title}`} className="mdp-btn mdp-primary">
                Join
              </GateButton>
            )}
            {me &&
              !o.isHost &&
              live &&
              (o.myStatus === null ||
                o.myStatus === "LEFT" ||
                o.myStatus === "DECLINED") && (
                <form
                  className="soc-row soc-grow"
                  onSubmit={(e) => {
                    e.preventDefault();
                    go("request", { message });
                  }}
                >
                  <label className="soc-sr" htmlFor="req-msg">
                    Message to the host
                  </label>
                  <input
                    id="req-msg"
                    className="soc-input soc-grow"
                    maxLength={500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Say hi to the host (optional)"
                  />
                  <button
                    className="mdp-btn mdp-primary"
                    disabled={act.busy || o.status === "FULL"}
                  >
                    {o.status === "FULL" ? "Full" : "Ask to join"}
                  </button>
                </form>
              )}
            {o.myStatus === "REQUESTED" && (
              <span className="mdp-badge">
                Request sent, waiting for the host
              </span>
            )}
            {o.myStatus === "INVITED" && live && (
              <>
                <button
                  className="mdp-btn mdp-primary"
                  disabled={act.busy || o.status === "FULL"}
                  onClick={() => go("invitation", { action: "accept" })}
                >
                  Accept invite
                </button>
                <button
                  className="mdp-btn"
                  disabled={act.busy}
                  onClick={() => go("invitation", { action: "decline" })}
                >
                  Decline
                </button>
              </>
            )}
            {me &&
              !o.isHost &&
              ["ACCEPTED", "REQUESTED", "INVITED"].includes(o.myStatus ?? "") &&
              live && (
                <button
                  className="mdp-btn"
                  disabled={act.busy}
                  onClick={() => go("leave")}
                >
                  {o.myStatus === "ACCEPTED" ? "Leave outing" : "Withdraw"}
                </button>
              )}
            {o.isHost && live && (
              <button
                className="mdp-btn soc-danger"
                disabled={act.busy}
                onClick={async () => {
                  if (await askConfirm({ title: "Cancel this outing?", message: "It is canceled for everyone who joined.", confirmLabel: "Cancel outing", cancelLabel: "Keep outing", danger: true })) go("cancel");
                }}
              >
                Cancel outing
              </button>
            )}
            <SaveButton targetType="OUTING" targetId={o.id} name={o.title} />
          </div>
        </section>

        <section className="mdp-card" aria-labelledby="members-h">
          <h2 id="members-h">Who’s going</h2>
          <div className="soc-row soc-line">
            <Avatar user={o.host} />
            <span className="soc-grow">
              {o.host.name} <span className="mdp-badge">Host</span>
            </span>
          </div>
          {o.members.map((m) => (
            <div key={m.user.id} className="soc-row soc-line">
              <Avatar user={m.user} />
              <span className="soc-grow">{m.user.name}</span>
              {o.isHost && live && (
                <button
                  className="mdp-btn"
                  disabled={act.busy}
                  onClick={() => go("remove", { userId: m.user.id })}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          {o.isHost && o.pending.length > 0 && (
            <>
              <h3>Requests and invitations</h3>
              {o.pending.map((m) => (
                <div key={m.user.id} className="soc-row soc-line">
                  <Avatar user={m.user} />
                  <div className="soc-grow">
                    {m.user.name}{" "}
                    <span className="mdp-badge">
                      {m.status === "REQUESTED" ? "wants to join" : "invited"}
                    </span>
                    {m.message && (
                      <div className="mdp-muted">“{m.message}”</div>
                    )}
                  </div>
                  {m.status === "REQUESTED" && (
                    <>
                      <button
                        className="mdp-btn mdp-primary"
                        disabled={act.busy || o.status === "FULL"}
                        onClick={() =>
                          go("respond", { userId: m.user.id, action: "accept" })
                        }
                      >
                        Accept
                      </button>
                      <button
                        className="mdp-btn"
                        disabled={act.busy}
                        onClick={() =>
                          go("respond", {
                            userId: m.user.id,
                            action: "decline",
                          })
                        }
                      >
                        Decline
                      </button>
                    </>
                  )}
                </div>
              ))}
            </>
          )}
          {o.isHost && live && (
            <form
              className="soc-row soc-invite"
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  await act.run(`outings/${id}/invite`, { username: invitee })
                ) {
                  setInvitee("");
                  reload();
                }
              }}
            >
              <label className="soc-sr" htmlFor="invitee">
                Invite by username
              </label>
              <input
                id="invitee"
                className="soc-input soc-grow"
                value={invitee}
                onChange={(e) => setInvitee(e.target.value)}
                placeholder="Invite by username"
              />
              <button
                className="mdp-btn"
                disabled={act.busy || !invitee.trim()}
              >
                Invite
              </button>
            </form>
          )}
        </section>
      </div>
      <aside className="mdp-card soc-chat-side" aria-label="Outing chat">
        <h2>Group chat</h2>
        {o.conversationId && live ? (
          <ChatPanel conversationId={o.conversationId} compact />
        ) : (
          <p className="mdp-muted">
            The group chat opens for the host and accepted members only.
          </p>
        )}
      </aside>
    </div>
  );
}
