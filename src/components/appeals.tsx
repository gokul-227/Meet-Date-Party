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
  reportId: string; reason: string;
  report: { targetType: string; reason: string; resolution: string; status: string };
};

export function Appeals({ review = false }: { review?: boolean }) {
  const path = review ? "appeals/review" : "appeals";
  const [rows, setRows] = useState<(MemberRow | ReviewRow)[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tick, reload] = useState(0);
  useEffect(() => {
    let live = true;
    api<(MemberRow | ReviewRow)[]>(path)
      .then(data => { if (live) { setRows(data); setError(""); } })
      .catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [path, tick]);

  async function submit(data: Record<string, string>) {
    setBusy(true);
    try {
      await api(path, data);
      setRows(undefined);
      reload(n => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <details>
    <summary>{review ? "Appeals for independent review" : "Appeal a report decision"}</summary>
    {error ? <p role="alert">{error} <button type="button" onClick={() => reload(n => n + 1)}>Refresh</button></p>
      : !rows ? <p>Loading…</p>
      : !rows.length ? <p>{review ? "No appeals assigned for independent review." : "No closed reports yet."}</p>
      : rows.map(row => "reportId" in row ? (
        <article key={row.reportId}>
          <h3>{row.report.targetType} · {row.report.status}</h3>
          <p>Report — {row.report.reason}</p>
          <p>Original decision — {row.report.resolution}</p>
          <p>Appeal — {row.reason}</p>
          <Button disabled={busy} onClick={() => submit({ reportId: row.reportId, decision: "UPHELD" })}>Uphold decision</Button>
          <Button disabled={busy} onClick={() => submit({ reportId: row.reportId, decision: "REOPENED" })}>Reopen report</Button>
        </article>
      ) : (
        <article key={row.id}>
          <h3>{row.targetType} · {new Date(row.createdAt).toLocaleString("en-GB")} · {row.status}</h3>
          {row.appeal ? <p>Appeal — {row.appeal.decision ?? "Awaiting independent review"}</p>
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
  </details>;
}
