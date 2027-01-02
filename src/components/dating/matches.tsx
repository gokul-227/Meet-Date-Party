"use client";
// Matches page and the pieces it shares with Chats.
import { TitleBand } from "@/components/title-band/title-band";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Clock, Flag } from "lucide-react";
import { Button } from "@/components/ui";
import { MATCH_PAGE, useLoad, useMatches, type Match } from "./context";
import { Card, Empty, LinkButton, LoadError, NameLine, Pager, Photo, SafetyCard, TileSkeleton, placeLine, shortDate } from "./parts";
import { ProfileDialog } from "./profile-view";
import { ReportDialog, type Person } from "./report";

type EndedMatch = { id: string; peer_id: string; name: string; ended: "unmatched" | "blocked"; ended_at: string; report_until: string; reported: boolean };

/** Matches that ended (unmatch or block) in the last 30 days: the person can still be reported from here. */
export function EndedMatches() {
  const { data, error, reload } = useLoad<{ items: EndedMatch[]; report_days: number }>("/matches/ended");
  const [reporting, setReporting] = useState<Person | null>(null);
  if (error && !data) return <LoadError error={error} onRetry={reload} />;
  if (!data?.items.length) return null;
  return (
    <section className="dt-group" aria-labelledby="dt-ended-title">
      <h2 id="dt-ended-title">Ended in the last {data.report_days} days</h2>
      <div className="dt-card">
        <p className="dt-muted">You can still report someone for {data.report_days} days after a match ends. We never tell them who reported them.</p>
        <ul className="dt-ended">
          {data.items.map((m) => (
            <li key={m.id}>
              <span>
                <strong>{m.name}</strong>
                <span className="dt-muted">
                  {m.ended === "blocked" ? "Blocked" : "Unmatched"} {shortDate(m.ended_at)} · report until {shortDate(m.report_until)}
                </span>
              </span>
              {m.reported ? (
                <span className="dt-muted">Reported</span>
              ) : (
                <Button size="sm" icon={<Flag size={16} />} onClick={() => setReporting({ id: m.peer_id, name: m.name })} aria-label={`Report ${m.name}`}>
                  Report
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
      {reporting && (
        <ReportDialog
          person={reporting}
          onClose={() => {
            setReporting(null);
            void reload();
          }}
        />
      )}
    </section>
  );
}

/** Page 1 is shared with the rail badge; later pages load on their own. */
export function useMatchPage() {
  const [offset, setOffset] = useState(0);
  const shared = useMatches();
  const later = useLoad<{ items: Match[] }>(offset ? `/matches?limit=${MATCH_PAGE}&offset=${offset}` : null);
  const list = offset ? later : shared;
  const pager = <Pager offset={offset} setOffset={setOffset} more={list.data?.items.length === MATCH_PAGE} size={MATCH_PAGE} />;
  return { ...list, offset, pager };
}
export function remaining(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "less than a minute";
  const h = Math.floor(ms / 3600000);
  if (h >= 1) return h === 1 ? "1 hour" : `${h} hours`;
  const m = Math.ceil(ms / 60000);
  return m === 1 ? "1 minute" : `${m} minutes`;
}
export function matchLine(m: Match) {
  if (m.state === "expired") return "Expired: nobody said hello in time";
  if (m.state === "pending" && m.expires_at) return `New match, ${remaining(m.expires_at)} left to say hello`;
  return m.message_count ? `${m.message_count} ${m.message_count === 1 ? "message" : "messages"}` : `Matched ${shortDate(m.created_at)}`;
}

function MatchTile({ m, onProfile }: { m: Match; onProfile: () => void }) {
  return (
    <article className={"dt-tile" + (m.state === "expired" ? " is-off" : "")}>
      <Link to={"/messages/" + m.conversation_id} className="dt-tile__photo" aria-label={`Chat with ${m.profile.name}`}>
        <Photo p={m.profile} lazy />
        {m.unread > 0 && <span className="dt-count">{m.unread} new</span>}
      </Link>
      <div className="dt-tile__body">
        <h3>
          <NameLine p={m.profile} />
        </h3>
        {placeLine(m.profile) && <p className="dt-muted">{placeLine(m.profile)}</p>}
        <p className="dt-tile__meta">
          {m.state !== "active" && <Clock size={14} aria-hidden="true" />}
          {matchLine(m)}
        </p>
        <div className="dt-tile__foot">
          <LinkButton to={"/messages/" + m.conversation_id} variant={m.state === "pending" ? "primary" : "soft"} block>
            {m.state === "pending" ? "Say hello" : "Open chat"}
          </LinkButton>
          <Button block onClick={onProfile} aria-label={`See ${m.profile.name}'s profile`}>
            Profile
          </Button>
        </div>
      </div>
    </article>
  );
}

export function Matches() {
  const { data, error, loading, reload, offset, pager } = useMatchPage();
  const [open, setOpen] = useState<Match | null>(null);
  const nav = useNavigate();
  const items = data?.items || [];
  const groups: [string, Match[]][] = [
    ["Say hello", items.filter((m) => m.state === "pending")],
    ["Chatting", items.filter((m) => m.state === "active")],
    ["Expired", items.filter((m) => m.state === "expired")],
  ];
  return (
    <>
      <TitleBand title="Matches" tone="dusk" art="night" sub="Say hello within 72 hours to keep a new match." />
      <div className="dt-cols">
        <div className="dt-stack">
          {loading ? (
            <TileSkeleton />
          ) : error && !data ? (
            <LoadError error={error} onRetry={reload} />
          ) : items.length ? (
            groups.map(
              ([title, list]) =>
                list.length > 0 && (
                  <section key={title} className="dt-group">
                    <h2>{title}</h2>
                    <div className="dt-tiles">
                      {list.map((m) => (
                        <MatchTile key={m.id} m={m} onProfile={() => setOpen(m)} />
                      ))}
                    </div>
                  </section>
                ),
            )
          ) : (
            <div className="dt-card">
              <Empty
                title={offset ? "No more matches" : "No matches yet"}
                text={offset ? "Go back to the page before this one." : "When you and someone else like each other, you can start a chat here."}
                link={offset ? undefined : "/discover"}
              />
            </div>
          )}
          {pager}
          {!offset && <EndedMatches />}
        </div>
        <aside className="dt-aside">
          <Card title="A good first message">
            <ul className="dt-list">
              <li>Ask about something in their profile.</li>
              <li>Keep it short and friendly.</li>
              <li>No answer is also an answer. Give people time.</li>
            </ul>
          </Card>
          <SafetyCard />
        </aside>
      </div>
      {open && (
        <ProfileDialog
          p={open.profile}
          onClose={() => setOpen(null)}
          onBlocked={() => {
            setOpen(null);
            void reload();
            nav("/matches");
          }}
        />
      )}
    </>
  );
}
