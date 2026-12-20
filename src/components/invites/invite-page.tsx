"use client";
// /invite (members only): the personal invite link and who joined through it. No rewards, no ranking.
import { useEffect, useState } from "react";
import Link from "next/link";
import { FriendsOutArt } from "@/components/artwork/scenes";
import { SharePanel } from "@/components/share/share-panel";
import { Avatar, Button } from "@/components/ui";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/client";
import { joinHref } from "@/lib/invites";
import "@/app/join/join.css";

type Joined = { user: { id: string; name: string; username: string; avatarId: string | null }; joinedAt: string };

export function InvitePage() {
  const askConfirm = useConfirm();
  const [code, setCode] = useState<string | null>(null);
  const [joined, setJoined] = useState<Joined[] | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([api<{ code: string }>("invites/link", {}), api<{ joined: Joined[] }>("invites")])
      .then(([link, list]) => {
        if (!live) return;
        setCode(link.code);
        setJoined(list.joined);
      })
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [tick]);

  async function reset() {
    if (!(await askConfirm({ title: "Get a new link?", message: "Links you already sent still open, but you will no longer see who joins through them.", confirmLabel: "Get a new link" }))) return;
    try {
      setCode((await api<{ code: string }>("invites/reset", {})).code);
      setNote("Your new link is ready. The old one is switched off.");
    } catch (e) {
      setNote((e as Error).message);
    }
  }
  return (
    <div className="invite-page">
      <header className="invite-hero">
        <div>
          <h1>Invite friends</h1>
          <p>Send your link. When someone joins through it, they show up here.</p>
        </div>
        <div className="invite-hero__art" aria-hidden="true">
          <FriendsOutArt />
        </div>
      </header>
      {error ? (
        <section className="invite-card" role="alert">
          <p>{error}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setError("");
              setTick((t) => t + 1);
            }}
          >
            Try again
          </Button>
        </section>
      ) : (
        <>
          <section className="invite-card" aria-labelledby="inv-link">
            <h2 id="inv-link">Your invite link</h2>
            {code ? (
              <SharePanel key={code} url={window.location.origin + joinHref(code)} title="Join me on Meet-Date-Party" text="Join me on Meet-Date-Party. It shows what is on in the city and makes it easy to plan things together." />
            ) : (
              <p className="muted" role="status">
                Loading your link…
              </p>
            )}
            <p className="muted">
              People who open it see your first name. They can choose to join without telling you.{" "}
              <button type="button" className="invite-textbtn" onClick={reset} disabled={!code}>
                Get a new link
              </button>
            </p>
            <p className="muted" role="status">
              {note}
            </p>
          </section>
          <section className="invite-card" aria-labelledby="inv-joined">
            <h2 id="inv-joined">Joined through your link{joined?.length ? ` (${joined.length})` : ""}</h2>
            {joined === null ? (
              <p className="muted">Loading…</p>
            ) : joined.length ? (
              <ul className="invite-list">
                {joined.map((j) => (
                  <li key={j.user.id}>
                    <Avatar user={j.user} size={40} />
                    <span>
                      <strong>{j.user.name}</strong>
                      <small>
                        @{j.user.username} · joined {new Date(j.joinedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nobody yet. Invites work best with a plan: share an event or start an outing.</p>
            )}
            <div className="invite-links">
              <Link className="ui-btn ui-btn--secondary" href="/events">
                Find an event
              </Link>
              <Link className="ui-btn ui-btn--secondary" href="/ideas">
                Get outing ideas
              </Link>
              <Link className="ui-btn ui-btn--secondary" href="/go-together/new">
                Start an outing
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
