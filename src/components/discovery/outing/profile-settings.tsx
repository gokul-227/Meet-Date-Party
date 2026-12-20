"use client";
import { UsersRound } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { EVENT_CATEGORIES, EVENT_CATEGORY_SLUGS, INTENTS, MUSIC_GENRES, readable } from "@/lib/discovery/taxonomy";
import { useCity } from "../shell-widgets";
import { ErrorBox, Skeleton, type UserCard, useAction, useApi } from "../soc-ui";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { type Profile } from "./types";

const isCategory = (slug: string) => (EVENT_CATEGORY_SLUGS as readonly string[]).includes(slug);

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

export function ProfileForm({ initial }: { initial: Profile }) {
  const city = useCity();
  const act = useAction();
  const [p, setP] = useState<Profile>(initial);
  const [saved, setSaved] = useState(false);
  const toggle = (key: "musicGenres" | "intents" | "interests", v: string) =>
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
    <section className="mdp-card soc-narrow people-settings-v3">
      <div className="people-settings-hero">
        <span className="people-v3-icon" aria-hidden="true">
          <UsersRound size={24} />
        </span>
        <div>
          <h1>Social profile &amp; privacy</h1>
          <p>Used for Go Together matches, communities and networking. We only store your home city, never your exact location.</p>
        </div>
      </div>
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
        <fieldset className="soc-fieldset">
          <legend>Interests</legend>
          <div className="mdp-chips">
            {EVENT_CATEGORIES.filter(([slug]) => slug !== "adult" && slug !== "other").map(([slug, name]) => (
              <button type="button" key={slug} className="mdp-chip" aria-pressed={p.interests.includes(slug)} onClick={() => toggle("interests", slug)}>
                {name}
              </button>
            ))}
          </div>
          <label>
            Other interests, separated by commas
            <input
              defaultValue={p.interests.filter((i) => !isCategory(i)).map(readable).join(", ")}
              onBlur={(e) => setP({ ...p, interests: [...p.interests.filter(isCategory), ...list(e.target.value).filter((i) => !isCategory(i))].slice(0, 30) })}
              placeholder="Climbing, wine"
            />
          </label>
        </fieldset>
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
                {readable(g)}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Languages, separated by commas
          <input
            defaultValue={p.languages.map(readable).join(", ")}
            onBlur={(e) =>
              setP({ ...p, languages: list(e.target.value).slice(0, 10) })
            }
            placeholder="English, German"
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

export function BlockedList() {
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
