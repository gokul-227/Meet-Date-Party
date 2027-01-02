"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { Button } from "@/components/ui";

type MemberRow = {
  id: string; createdAt: string; targetType: string; status: string;
  eligible: boolean; appeal: { decision: string | null } | null;
};
type ReviewRow = {
  reportId: string; reason: string; mine: boolean;
  report: { targetType: string; reason: string; resolution: string; status: string };
};

type SuspensionRow = { id: string; reason: string; appeal: string; appealedAt: string; createdAt: string; mine: boolean; user: { username: string } };
type Row = MemberRow | ReviewRow;
type Review = { reports: ReviewRow[]; suspensions: SuspensionRow[] };
const label = (v: string) => v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, " ");
const day = (v: string) => new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function Appeals({ review = false }: { review?: boolean }) {
  const path = review ? "appeals/review" : "appeals";
  const [rows, setRows] = useState<Row[]>();
  const [suspensions, setSuspensions] = useState<SuspensionRow[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tick, reload] = useState(0);
  const [saved, setSaved] = useState("");
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    api<MemberRow[] | Review>(path)
      .then(data => {
        if (!live) return;
        setRows(Array.isArray(data) ? data : data.reports);
        setSuspensions(Array.isArray(data) ? [] : data.suspensions);
        setError("");
      })
      .catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [path, tick]);

  async function submit(data: Record<string, string>, done = "") {
    setBusy(true);
    setSaved("");
    try {
      await api(path, data);
      setSaved(done);
      setRows(undefined);
      reload(n => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const total = (rows?.length ?? 0) + suspensions.length;
  // Staff see one appeal at a time so the queue below stays in reach; the rest are one tap away.
  const shown = (i: number) => !review || all || i === 0;
  const Box = review ? "section" : "details";
  return <Box className={review ? "adm-appeals" : undefined} aria-labelledby={review ? "adm-appeals-title" : undefined}>
    {review ? <h2 id="adm-appeals-title">Appeals to decide{total ? ` (${total})` : ""}</h2> : <summary>Appeal a report decision</summary>}
    {review && saved && <p role="status" className="adm-note">{saved}</p>}
    {review && !error && suspensions.filter((_, i) => shown(i)).map(s => (
      <article key={s.id} className="mdp-card">
        <h3>Suspended account · @{s.user.username}</h3>
        <p>Suspended on {day(s.createdAt)}{s.mine ? " by you" : ""}. Reason: {s.reason || "none recorded"}</p>
        <p>Their appeal, {day(s.appealedAt)}: {s.appeal}</p>
        <form onSubmit={event => {
          event.preventDefault();
          const lift = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "LIFTED";
          void submit({ suspensionId: s.id, decision: lift ? "LIFTED" : "UPHELD", note: String(new FormData(event.currentTarget).get("note")) },
            lift ? `Suspension of @${s.user.username} lifted. They can sign in again.` : `Suspension of @${s.user.username} kept. They see your answer when they next sign in.`);
        }}>
          <label className="adm-field">Answer to the member, shown when they next sign in <textarea name="note" maxLength={500} /></label>
          <div className="adm-actions">
            <Button type="submit" value="LIFTED" disabled={busy}>Lift the suspension</Button>
            <Button type="submit" value="UPHELD" disabled={busy}>Keep the suspension</Button>
          </div>
        </form>
      </article>
    ))}
    {error ? <p role="alert">{error} <button type="button" onClick={() => reload(n => n + 1)}>Refresh</button></p>
      : !rows ? <p>Loading…</p>
      : !rows.length ? (total ? null : <p>{review ? "No appeals waiting." : "No closed reports yet."}</p>)
      : rows.filter((_, i) => shown(i + (suspensions.length ? 1 : 0))).map(row => "reportId" in row ? (
        <article key={row.reportId} className="mdp-card">
          <h3>{label(row.report.targetType)} report · {label(row.report.status)}</h3>
          <p>Report — {row.report.reason}</p>
          <p>Original decision{row.mine ? " (yours)" : ""} — {row.report.resolution}</p>
          <p>Appeal — {row.reason}</p>
          <p className="mdp-muted">Uphold keeps the original decision. Reopen puts the report back in the queue for a new decision.</p>
          <div className="adm-actions">
            <Button disabled={busy} onClick={() => submit({ reportId: row.reportId, decision: "UPHELD" }, "Appeal answered: the original decision stands.")}>Uphold decision</Button>
            <Button disabled={busy} onClick={() => submit({ reportId: row.reportId, decision: "REOPENED" }, "Report reopened. It is back in the moderation queue.")}>Reopen report</Button>
          </div>
        </article>
      ) : (
        <article key={row.id}>
          <h3>{row.targetType} · {new Date(row.createdAt).toLocaleString("en-GB")} · {row.status}</h3>
          {row.appeal ? <p>Appeal — {row.appeal.decision ?? "Waiting for review"}</p>
            : !row.eligible ? <Link href="/support">Contact support to appeal this decision</Link>
            : <form onSubmit={event => {
              event.preventDefault();
              void submit({ reportId: row.id, reason: String(new FormData(event.currentTarget).get("reason")) });
            }}>
              <label>Reason for appeal <select required name="reason" defaultValue="">
                <option value="" disabled>Choose a reason</option>
                <option>Missed context</option>
                <option>Incorrect outcome</option>
                <option>Safety concern</option>
              </select></label>
              <Button type="submit" disabled={busy}>Submit one appeal</Button>
            </form>}
        </article>
      ))}
    {review && !all && total > 1 && <Button onClick={() => setAll(true)}>Show the other {total - 1} {total - 1 === 1 ? "appeal" : "appeals"}</Button>}
  </Box>;
}
