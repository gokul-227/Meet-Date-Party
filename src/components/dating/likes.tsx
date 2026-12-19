"use client";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Heart, Star } from "lucide-react";
import { Tabs } from "@/components/ui";
import type { Profile } from "./api";
import { useLoad, useMatches } from "./context";
import { Card, Empty, LinkButton, LoadError, MatchStrip, NameLine, PageHead, Pager, Photo, SafetyCard, TileSkeleton, placeLine, shortDate } from "./parts";

const PAGE = 20;
type Like = Profile & { kind: string; created_at: string };

function LikeTile({ p, sent }: { p: Like; sent: boolean }) {
  const match = useMatches().data?.items.find((m) => m.peer_id === p.id);
  const to = match ? "/messages/" + match.conversation_id : "/people/" + p.id;
  return (
    <article className="dt-tile">
      <Link to={to} state={sent ? { answered: true } : undefined} className="dt-tile__photo" aria-label={match ? `Chat with ${p.name}` : `See ${p.name}'s profile`}>
        <Photo p={p} lazy />
      </Link>
      <div className="dt-tile__body">
        <h2>
          <NameLine p={p} />
        </h2>
        {placeLine(p) && <p className="dt-muted">{placeLine(p)}</p>}
        <p className="dt-tile__meta">
          {p.kind === "interest" ? <Star size={14} aria-hidden="true" /> : <Heart size={14} aria-hidden="true" />}
          {p.kind === "interest" ? "Enhanced interest" : "Like"}, {shortDate(p.created_at)}
        </p>
        <div className="dt-tile__foot">
          {match ? (
            <LinkButton to={to} variant="soft" block>
              Open chat
            </LinkButton>
          ) : sent ? (
            <span className="dt-muted">No answer yet</span>
          ) : (
            <LinkButton to={to} variant="primary" block>
              See profile
            </LinkButton>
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
  const sent = tab === "sent";
  return (
    <>
      <PageHead title="Likes" />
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
                    ? "Premium shows you who they are. Without it you can still match: if you like someone who liked you, it becomes a match right away."
                    : "When someone likes you, the number shows here. A finished profile with clear photos helps."
                }
              >
                <LinkButton to="/discover" variant={data.count ? "secondary" : "primary"}>
                  Go to Discover
                </LinkButton>
                <LinkButton to="/plans" variant={data.count ? "primary" : "secondary"}>
                  See Premium
                </LinkButton>
              </Empty>
            </div>
          ) : data?.items.length ? (
            <div className="dt-tiles">
              {data.items.map((p) => (
                <LikeTile key={p.id} p={p} sent={sent} />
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
    </>
  );
}
