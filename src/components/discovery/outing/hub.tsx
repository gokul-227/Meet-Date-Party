"use client";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import type { ModuleProps } from "../router";
import { useCity } from "../shell-widgets";
import { Empty, ErrorBox, OUTING_KIND_LABELS, SignInPrompt, Skeleton, type UserCard, useAction, useApi, when } from "../soc-ui";
import { type Outing, type Person, type Profile } from "./types";
import { OutingCard, PersonCard } from "./cards";

export function Hub({ me }: { me: ModuleProps["me"] }) {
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
    <div className="soc-page people-v3-page">
      <section className="people-v3-hero"><span className="people-v3-art" aria-hidden="true"><svg viewBox="0 0 180 100"><rect width="180" height="100" rx="22" fill="#dce9ff"/><circle cx="58" cy="38" r="17" fill="#0866ff"/><circle cx="122" cy="38" r="17" fill="#e4405f"/><path d="M30 90q4-36 28-36t28 36m8 0q4-36 28-36t28 36" fill="#31a24c"/><path d="m89 20 4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#ffb928"/></svg></span><div><span className="people-v3-kicker">Go Together</span><h1>Make a plan with people nearby</h1><p>Browse open outings and meet members who have chosen to go out together.</p></div><div className="people-v3-stat"><span>City</span><strong>{city?.name ?? "Choose a city"}</strong></div></section>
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
