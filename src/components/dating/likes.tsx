"use client";
import { TitleBand } from "@/components/title-band/title-band";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Heart, Star, X } from "lucide-react";
import { Button, Tabs } from "@/components/ui";
import { post, type Profile } from "./api";
import { useLoad, useMatches } from "./context";
import { MatchDialog } from "./discover";
import { Card, Empty, LinkButton, LoadError, MatchStrip, NameLine, Note, Pager, Photo, SafetyCard, TileSkeleton, placeLine, shortDate } from "./parts";

const PAGE = 20;
type Like = Profile & { kind: string; created_at: string };

/** Where a like stands, as a path: liked, their answer, match. */
function LikePath({ matched }: { matched: boolean }) {
  return (
    <ol className="dt-likepath" aria-label={matched ? "Liked, they liked you back, match" : "Liked, waiting for their answer"}>
      <li className="is-done">
        <Check size={12} aria-hidden="true" /> Liked
      </li>
      <li className={matched ? "is-done" : "is-now"}>{matched ? "Liked back" : "Their answer"}</li>
      <li className={matched ? "is-done" : ""}>Match</li>
    </ol>
  );
}

function LikeTile({ p, sent, onAnswer }: { p: Like; sent: boolean; onAnswer: (kind: "like" | "pass", p: Like) => Promise<void> }) {
  const match = useMatches().data?.items.find((m) => m.peer_id === p.id);
  const [busy, setBusy] = useState<"" | "like" | "pass">("");
  const to = match ? "/messages/" + match.conversation_id : "/people/" + p.id;
  const answer = async (kind: "like" | "pass") => {
    setBusy(kind);
    try {
      await onAnswer(kind, p);
    } finally {
      setBusy("");
    }
  };
  return (
    <article className="dt-tile">
      <Link to={to} state={sent ? { answered: true } : undefined} className="dt-tile__photo" aria-label={match ? `Chat with ${p.name}` : `See ${p.name}'s profile`}>
        <Photo p={p} lazy />
        {p.kind === "interest" && (
          <span className="dt-tile__badge">
            <Star size={12} aria-hidden="true" /> Interest
          </span>
        )}
      </Link>
      <div className="dt-tile__body">
        <h2>
          <NameLine p={p} />
        </h2>
        {placeLine(p) && <p className="dt-muted">{placeLine(p)}</p>}
        {sent ? (
          <LikePath matched={Boolean(match)} />
        ) : (
          <p className="dt-tile__meta">
            {p.kind === "interest" ? <Star size={14} aria-hidden="true" /> : <Heart size={14} aria-hidden="true" />}
            {p.kind === "interest" ? "Sent you enhanced interest" : "Likes you"}, {shortDate(p.created_at)}
          </p>
        )}
        <div className="dt-tile__foot">
          {match ? (
            <LinkButton to={to} variant="soft" block>
              Open chat
            </LinkButton>
          ) : sent ? (
            <span className="dt-muted">Sent {shortDate(p.created_at)}</span>
          ) : (
            <div className="dt-tile__answer">
              <Button size="sm" variant="primary" icon={<Heart size={16} fill="currentColor" />} loading={busy === "like"} disabled={Boolean(busy)} onClick={() => void answer("like")} aria-label={`Like back, ${p.name}`}>
                Like back
              </Button>
              <Button size="sm" icon={<X size={16} />} loading={busy === "pass"} disabled={Boolean(busy)} onClick={() => void answer("pass")} aria-label={`Pass, ${p.name}`}>
                Pass
              </Button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function Likes() {
  const [tab, setTab] = useState("received"),
    [offset, setOffset] = useState(0);
  const { data, error, loading, reload } = useLoad<{ items: Like[]; gated?: boolean; count?: number }>(`/likes/${tab}?offset=${offset}`);
  const matches = useMatches();
  const [err, setErr] = useState(""),
    [matched, setMatched] = useState<{ conversationId: string; person: Profile } | null>(null);
  const sent = tab === "sent";
  /** Answer a like from the list: a like back is a match straight away. */
  async function onAnswer(kind: "like" | "pass", p: Like) {
    setErr("");
    try {
      const d = await post(`/discovery/${p.id}/${kind}`);
      if (d.matched) setMatched({ conversationId: d.conversationId, person: p });
      await Promise.all([reload(), matches.reload()]);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <>
      <TitleBand title="Likes" tone="sunset" art="dating" sub={sent ? "People you liked, and where each one stands." : "Like someone back and you can chat straight away."} />
      <Note tone="error">{err}</Note>
      <div className="dt-card dt-card--flush">
        <Tabs
          label="Likes"
          value={tab}
          onChange={(id) => {
            setTab(id);
            setOffset(0);
          }}
          items={[
            { id: "received", label: "Likes you" },
            { id: "sent", label: "You liked" },
          ]}
        />
      </div>
      <div className="dt-cols">
        <div className="dt-stack">
          {loading ? (
            <TileSkeleton />
          ) : error && !data ? (
            <LoadError error={error} onRetry={reload} />
          ) : data?.gated ? (
            <div className="dt-card">
              <Empty
                title={data.count ? `${data.count} ${data.count === 1 ? "person has" : "people have"} liked you` : "No likes yet"}
                text={
                  data.count
                    ? "We do not show who they are yet. You can still match: if you like someone who liked you, it becomes a match right away."
                    : "When someone likes you, the number shows here. A finished profile with clear photos helps."
                }
              >
                <LinkButton to="/discover" variant="primary">
                  Go to Discover
                </LinkButton>
              </Empty>
            </div>
          ) : data?.items.length ? (
            <div className="dt-tiles">
              {data.items.map((p) => (
                <LikeTile key={p.id} p={p} sent={sent} onAnswer={onAnswer} />
              ))}
            </div>
          ) : (
            <div className="dt-card">
              {offset ? (
                <Empty title="No more people here" text="Go back to the page before this one." />
              ) : sent ? (
                <Empty title="You have not liked anyone yet" text="People you like are listed here while you wait for an answer." link="/discover" />
              ) : (
                <Empty title="No likes yet" text="When someone likes you, they show up here." link="/discover" />
              )}
            </div>
          )}
          <Pager offset={offset} setOffset={setOffset} more={data?.items.length === PAGE} size={PAGE} />
        </div>
        <aside className="dt-aside">
          <MatchStrip />
          <Card title="How likes work">
            <ul className="dt-list">
              <li>We tell people that someone liked them, not who.</li>
              <li>When you both like each other, it is a match and you can chat.</li>
              <li>A comment sent with a like becomes your first message.</li>
            </ul>
          </Card>
          <SafetyCard />
        </aside>
      </div>
      {matched && <MatchDialog match={matched} person={matched.person} onClose={() => setMatched(null)} />}
    </>
  );
}
