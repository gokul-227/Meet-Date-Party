"use client";
// Settings › Your reports: every report this member made, what happened, and one appeal per decision, in the open.
// GET/POST /api/appeals (src/lib/discovery/handlers/appeals.ts). Staff decide appeals in the console (Appeals review).
import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Flag, RotateCcw, Scale } from "lucide-react";
import { api } from "@/lib/client";
import { Button, ErrorState, Select, Skeleton, useToast } from "@/components/ui";
import "./your-reports.css";

type Row = {
  id: string;
  createdAt: string;
  targetType: string;
  reason: string;
  outcome: "WAITING" | "ACTION" | "NONE";
  eligible: boolean;
  appeal: { decision: "UPHELD" | "REOPENED" | null } | null;
};

const NOUN: Record<string, string> = {
  USER: "a person",
  POST: "a post",
  COMMENT: "a comment",
  MESSAGE: "a message",
  EVENT: "an event",
  VENUE: "a place",
  COMMUNITY: "a community",
  OUTING: "a plan",
  STORY: "a story",
};
const day = (v: string) => new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** The one line that says where the report stands, newest step first. */
function stand(r: Row): { icon: React.ReactNode; text: string; tone: "wait" | "done" } {
  if (r.appeal?.decision === "REOPENED")
    return { icon: <RotateCcw size={16} aria-hidden="true" />, text: "Appeal accepted: a moderator is looking at it again", tone: "wait" };
  if (r.appeal?.decision === "UPHELD")
    return { icon: <Scale size={16} aria-hidden="true" />, text: `Appeal answered: the decision stands (${r.outcome === "ACTION" ? "action taken" : "no action needed"})`, tone: "done" };
  if (r.appeal) return { icon: <Clock size={16} aria-hidden="true" />, text: "Appeal sent: another moderator looks at it where there is one", tone: "wait" };
  if (r.outcome === "WAITING") return { icon: <Clock size={16} aria-hidden="true" />, text: "Waiting for a moderator", tone: "wait" };
  return { icon: <CheckCircle2 size={16} aria-hidden="true" />, text: r.outcome === "ACTION" ? "Decided: action taken" : "Decided: no action needed", tone: "done" };
}

export function YourReports() {
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let live = true;
    api<Row[]>("appeals")
      .then((d) => live && (setRows(d), setError("")))
      .catch((e) => live && setError((e as Error).message || "Couldn't load your reports."));
    return () => {
      live = false;
    };
  }, [tick]);
  if (error)
    return (
      <ErrorState title="Couldn't load your reports" onRetry={() => setTick((t) => t + 1)} headingLevel={3}>
        {error}
      </ErrorState>
    );
  if (!rows)
    return (
      <div role="status" aria-busy="true" aria-label="Loading your reports" className="yr-list">
        <Skeleton height={64} />
      </div>
    );
  if (!rows.length)
    return (
      <p className="yr-empty">
        <Flag size={16} aria-hidden="true" /> You haven&apos;t reported anything. Use Report on a post, a profile or a chat when something is wrong;
        it shows here with the decision. <Link href="/safety#report">How reporting works</Link>
      </p>
    );
  return (
    <ul className="yr-list">
      {rows.map((r) => {
        const s = stand(r);
        const canAppeal = r.outcome !== "WAITING" && !r.appeal;
        return (
          <li key={r.id} className="yr-row">
            <div className="yr-row__head">
              <b>You reported {NOUN[r.targetType] ?? "something"}</b>
              <small>{day(r.createdAt)}</small>
            </div>
            <p className="yr-row__reason">&ldquo;{r.reason}&rdquo;</p>
            <p className={"yr-row__stand yr-row__stand--" + s.tone}>
              {s.icon} {s.text}
            </p>
            {canAppeal &&
              (r.eligible ? (
                <form
                  className="yr-appeal"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!reason[r.id]) return;
                    setBusy(r.id);
                    try {
                      await api("appeals", { reportId: r.id, reason: reason[r.id] });
                      toast("Appeal sent. We'll tell you the answer.", "success");
                      setRows(undefined);
                      setTick((t) => t + 1);
                    } catch (err) {
                      toast((err as Error).message || "Couldn't send the appeal. Try again.", "error");
                    } finally {
                      setBusy("");
                    }
                  }}
                >
                  <Select
                    label="Disagree? Appeal once"
                    value={reason[r.id] ?? ""}
                    onChange={(e) => setReason((x) => ({ ...x, [r.id]: e.target.value }))}
                    required
                  >
                    <option value="" disabled>
                      Choose a reason
                    </option>
                    <option>Missed context</option>
                    <option>Incorrect outcome</option>
                    <option>Safety concern</option>
                  </Select>
                  <Button type="submit" size="sm" loading={busy === r.id} disabled={!reason[r.id]}>
                    Send appeal
                  </Button>
                </form>
              ) : (
                <p className="yr-row__note">
                  To appeal this one, <Link href="/support">contact support</Link>.
                </p>
              ))}
          </li>
        );
      })}
    </ul>
  );
}
