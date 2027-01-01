"use client";
import { HeadArt } from "@/components/artwork/head-art";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import type { ModuleProps } from "../router";
import { CityPrompt } from "../city-prompt";
import { useCity } from "../shell-widgets";
import { Empty, ErrorBox, OUTING_KIND_LABELS, SignInPrompt, Skeleton, type UserCard, useAction, useApi, when } from "../soc-ui";
import { type Outing, type Person} from "./types";
import { OutingCard, PersonCard } from "./cards";

export function Hub({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  // Read from the router, so the "Kinds of outing" links also work while this page is open.
  const requested = useSearchParams().get("kind") ?? "";
  const kind = requested in OUTING_KIND_LABELS ? requested : "";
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
        <HeadArt name="plans" priority />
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
                <div className="soc-answer">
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
              </div>
            ))}
            {mine.data.invites.map((o) => (
              <div key={o.id} className="soc-row soc-line">
                <Avatar user={o.host} />
                <div className="soc-grow">
                  <strong>{o.host.name}</strong> invited you to{" "}
                  <Link href={`/outings/${o.id}`}>{o.title}</Link> ·{" "}
                  {when(o.startsAt, o.city.timezone)}
                </div>
                <div className="soc-answer">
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
          <CityPrompt path="/go-together">See outings near you and people looking for company.</CityPrompt>
        ) : cityData.loading ? (
          <Skeleton />
        ) : cityData.error ? (
          <ErrorBox error={cityData.error} onRetry={cityData.reload} />
        ) : list.length === 0 ? (
          <div className="ui-card"><Empty
            art="calendar"
            title={`No open outings ${tab === "tonight" ? "tonight" : "this weekend"} in ${city.name} yet`}
          >
            Outings are created by members.{" "}
            <Link href="/go-together/new">Start one</Link> and others can ask to
            join.
          </Empty></div>
        ) : (
          <div className="mdp-grid">
            {list.map((o) => (
              <OutingCard key={o.id} o={o} />
            ))}
          </div>
        )}
      </section>

      {city && (
      <section aria-labelledby="gt-people" className="soc-section">
        <h2 id="gt-people">
          People looking for company in {city.name}
        </h2>
        <p className="mdp-muted">
          To go with someone, open an <Link href={`/events?city=${city.slug}`}>event you both like</Link> and choose “Find people to go with”.
        </p>
        {!me ? (
          <SignInPrompt what="see people who opted in to go out together" />
        ) : cityData.loading ? (
          <Skeleton rows={2} />
        ) : (cityData.data?.people.length ?? 0) === 0 ? (
          <div className="ui-card"><Empty art="people" title="Nobody has opted in here yet">
            People appear here only after turning on “Show me in Go Together”
            and choosing “Someone to go out with”.{" "}
            <Link href="/go-together/settings">Opt in yourself</Link>.
          </Empty></div>
        ) : (
          <div className="mdp-grid">
            {cityData.data!.people.map((p) => (
              <PersonCard
                key={p.user.id}
                p={p}
              />
            ))}
          </div>
        )}
      </section>
      )}

      {me && (
        <section aria-labelledby="gt-mine" className="soc-section">
          <h2 id="gt-mine">My outings and requests</h2>
          {hosting.loading || mine.loading ? (
            <Skeleton rows={2} />
          ) : (hosting.data?.items.length ?? 0) +
              (mine.data?.requests.length ?? 0) ===
            0 ? (
            <div className="ui-card"><Empty art="calendar" title="You have no outings yet">
              Create one, or ask to join an open outing above.
            </Empty></div>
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
