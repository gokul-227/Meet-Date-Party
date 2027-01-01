"use client";
// Moderation queue: one list over the three report stores (src/lib/admin/queue.ts).
// Social and post reports are decided right here, in a panel beside the list; after each decision the
// next open report opens. Dating safety reports keep their own screen (they carry dating-only evidence).
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ExternalLink } from "lucide-react";
import { Appeals } from "../appeals";
import { Can, Head, Empty, Failure, Loading, Monogram, Select, Status, Toolbar, useAdmin, usePerms, when, words } from "./kit";
import { reportActions } from "./trust";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";
import type { QueueRow } from "@/lib/admin/queue";
import "./queue.css";

type Data = {
  cases: { key: string; type: string; label: string; reports: number; reporters: number; reasons: string[] }[];
  rows: QueueRow[]; datingAvailable: boolean; openSocialByType: Record<string, number>; openDating: number };
const SOURCE_LABEL: Record<string, string> = { legacy: "Post report (legacy)", social: "Social report", dating: "Dating safety" };
const decidable = (r: QueueRow) => r.source !== "dating";
const sameSubject = (a: QueueRow, b: QueueRow) => a.targetType === b.targetType && a.targetId === b.targetId && !!a.targetId;

export function AdminQueue() {
  const [status, setStatus] = useState("OPEN");
  const [source, setSource] = useState("");
  const [order, setOrder] = useState("new");
  const [find, setFind] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const { data, error, reload, loading } = useAdmin<Data>(`console/queue?status=${status}${source ? `&source=${source}` : ""}`);
  const rows = useMemo(() => {
    const q = find.trim().toLowerCase();
    const list = (data?.rows ?? []).filter((r) => !q || [r.targetLabel, r.reason, r.reporter, r.category, r.targetType].some((v) => v?.toLowerCase().includes(q)));
    return order === "old" ? [...list].reverse() : list;
  }, [data, find, order]);
  const current = rows.find((r) => r.key === picked) ?? null;
  const openSocial = Object.values(data?.openSocialByType ?? {}).reduce((s, n) => s + n, 0);

  function decided(row: QueueRow, what: string) {
    const at = rows.findIndex((r) => r.key === row.key);
    const after = [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))];
    const next = after.find((r) => r.status === "OPEN" && decidable(r) && r.key !== row.key);
    setDone(next ? `${what}. The next open report is showing.` : `${what}. No more open reports to decide here.`);
    setPicked(next?.key ?? null);
    reload();
  }

  const counts = data
    ? [`${openSocial} open social`, data.datingAvailable ? `${data.openDating} open dating` : "dating unavailable"].join(" · ")
    : undefined;

  return (
    <section className={`adm-q${current ? " adm-q--picked" : ""}`}>
      <Head compact title="Moderation queue" sub={counts ?? "Open reports from every source. Pick one to decide it here."} accent="red" />
      <Can p="reports.manage"><div className="adm-q-appeals"><Appeals review /></div></Can>
      <Toolbar>
        <Select label="Status" value={status} onChange={(v) => { setStatus(v); setPicked(null); }} options={[["OPEN", "Open"], ["ALL", "All statuses"]]} />
        <Select
          label="Source"
          value={source}
          onChange={(v) => { setSource(v); setPicked(null); }}
          options={[["", "All sources"], ["social", "Social reports"], ["legacy", "Post reports (legacy)"], ["dating", "Dating safety"]]}
        />
        <Select label="Order" value={order} onChange={setOrder} options={[["new", "Newest first"], ["old", "Oldest first"]]} />
        <label className="adm-q-find">
          <span className="adm-sr">Search reports</span>
          <input type="search" placeholder="Search reports" value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
      </Toolbar>
      {done && <p className="adm-note adm-q-done" role="status"><CheckCircle2 size={16} aria-hidden="true" /> {done}</p>}
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <Failure error={error} retry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {!data.datingAvailable && (!source || source === "dating") && (
            <p className="adm-note" role="status">
              Dating reports are not available here (dating database not configured or unreachable). Open Dating safety once the service is back.
            </p>
          )}
          <div className="adm-q-split">
            <div className="adm-q-list">
              <h2 className="adm-sr">Reports ({rows.length})</h2>
              {!rows.length ? (
                <Empty title={find ? "No reports match this search" : status === "OPEN" ? "No open reports" : "No reports"}>
                  <div className="adm-actions">
                    {find && <button className="ui-btn ui-btn--secondary" onClick={() => setFind("")}>Clear the search</button>}
                    <button className="ui-btn ui-btn--secondary" onClick={reload}>Refresh queue</button>
                  </div>
                </Empty>
              ) : (
                <ol>
                  {rows.map((r) => (
                    <li key={r.key}>
                      <QueueItem row={r} active={r.key === picked} onPick={() => { setPicked(r.key); setDone(""); }} />
                    </li>
                  ))}
                </ol>
              )}
              {!!data.cases.length && (
                <section className="adm-q-cases">
                  <h2>Repeated reports in the last 24 hours</h2>
                  <p className="mdp-muted">Open reports from at least two people about the same subject.</p>
                  {data.cases.map((group) => (
                    <details key={group.key}>
                      <summary>{words(group.type)} · {group.label} — {group.reports} reports from {group.reporters} people</summary>
                      <ul>{group.reasons.map((reason, i) => <li key={i}>{reason}</li>)}</ul>
                    </details>
                  ))}
                </section>
              )}
            </div>
            <div className="adm-q-panel">
              {current ? (
                <Decide key={current.key} row={current} related={rows.filter((r) => r.key !== current.key && sameSubject(r, current))} onBack={() => setPicked(null)} onDone={decided} />
              ) : (
                <div className="adm-q-hint">
                  <h2>{rows.some((r) => r.status === "OPEN") ? "Pick a report to decide it" : "Nothing waiting for a decision"}</h2>
                  <p className="mdp-muted">
                    {rows.some((r) => r.status === "OPEN")
                      ? "The report, what was reported and your choices show here. After each decision the next open report opens."
                      : "New reports appear in this list as members send them."}
                  </p>
                  {rows.some((r) => r.status === "OPEN" && decidable(r)) && (
                    <Button variant="primary" onClick={() => setPicked(rows.find((r) => r.status === "OPEN" && decidable(r))!.key)}>Start with the first open report</Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export function QueueItem({ row: r, active, onPick }: { row: QueueRow; active: boolean; onPick: () => void }) {
  const body = (
    <>
      <span className="adm-q-item__top">
        <Status value={r.targetType} />
        {r.priority && <Status value="PRIORITY" />}
        {r.status !== "OPEN" && <Status value={r.status} />}
        <span className="adm-q-item__when">{when(r.createdAt)}</span>
      </span>
      <strong className="adm-q-item__label">{r.targetLabel}</strong>
      <span className="adm-q-item__reason">{r.category ? `${words(r.category)}: ` : ""}{r.reason}</span>
      <span className="adm-q-item__meta">{SOURCE_LABEL[r.source]}{r.reporter ? ` · from ${r.reporter}` : ""}</span>
    </>
  );
  if (!decidable(r)) {
    return (
      <Link className="adm-q-item" href={r.actionHref}>
        {body}
        <span className="adm-q-item__go">Open in Dating safety <ExternalLink size={14} aria-hidden="true" /></span>
      </Link>
    );
  }
  return (
    <button type="button" className="adm-q-item" aria-current={active ? "true" : undefined} onClick={onPick}>
      {body}
    </button>
  );
}

export function Decide({ row, related, onBack, onDone }: { row: QueueRow; related: QueueRow[]; onBack: () => void; onDone: (row: QueueRow, what: string) => void }) {
  const can = usePerms().can("reports.manage");
  const actions = useMemo(() => reportActions(row.targetType, row.targetLabel), [row.targetType, row.targetLabel]);
  const [choice, setChoice] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 959px)").matches) head.current?.closest("article")?.scrollIntoView({ block: "start" });
  }, []);
  const action = choice === null ? null : actions[choice];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!action || !note.trim()) return;
    setBusy(true);
    setErr("");
    try {
      await api(`admin-v2/reports/${row.id}/${action.key}`, { note, ...(action.extra ?? {}) });
      onDone(row, `Decided: ${action.label}`);
    } catch (e) {
      const m = (e as Error).message;
      setErr(/not open|already/i.test(m) ? "Someone already decided this report. Refresh the queue to see the decision." : m);
      setBusy(false);
    }
  }

  return (
    <article className="adm-q-decide" aria-labelledby="adm-q-decide-title">
      <button type="button" className="adm-link adm-q-back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Back to the list</button>
      <h2 id="adm-q-decide-title" ref={head} tabIndex={-1}>{words(row.targetType)} report</h2>
      <p className="adm-q-target">
        {row.targetHref ? (
          <a href={row.targetHref} target="_blank" rel="noreferrer">{row.targetLabel} <ExternalLink size={14} aria-hidden="true" /><span className="adm-sr"> (opens in a new tab)</span></a>
        ) : row.targetLabel}
      </p>
      <blockquote className="adm-q-reason">{row.category ? `${words(row.category)}: ` : ""}{row.reason || "No reason given."}</blockquote>
      <dl className="adm-q-facts">
        <div><dt>Received</dt><dd>{when(row.createdAt)}</dd></div>
        <div><dt>From</dt><dd>{row.reporter ? <span className="adm-identity"><Monogram label={row.reporter} />{row.reporter}</span> : "—"}</dd></div>
        <div><dt>Source</dt><dd>{SOURCE_LABEL[row.source]}</dd></div>
        <div><dt>Status</dt><dd><Status value={row.status} />{row.priority && <> <Status value="PRIORITY" /></>}</dd></div>
      </dl>
      {!!related.length && (
        <section className="adm-q-related">
          <h3>{related.length} more {related.length === 1 ? "report" : "reports"} about this</h3>
          <ul>{related.map((r) => <li key={r.key}>{r.reason}<span className="adm-meta"> · {when(r.createdAt)}{r.reporter ? ` · ${r.reporter}` : ""}</span></li>)}</ul>
        </section>
      )}
      {row.status !== "OPEN" ? (
        <p className="adm-note">This report is closed. <Link href="/admin/moderation">See past decisions in Social reports</Link>.</p>
      ) : !can ? (
        <p className="adm-note">Your role can read reports but not decide them.</p>
      ) : (
        <form className="adm-q-form" onSubmit={submit}>
          <fieldset>
            <legend>Decision</legend>
            {actions.map((a, i) => (
              <label key={a.label} className={`adm-q-choice${a.tone === "danger" ? " adm-q-choice--danger" : ""}`}>
                <input type="radio" name="decision" checked={choice === i} onChange={() => setChoice(i)} />
                <span><strong>{a.label}</strong>{a.consequence && <span className="mdp-muted">{a.consequence}</span>}</span>
              </label>
            ))}
          </fieldset>
          <label className="adm-field">
            Reason (may be shared with the member, so do not name who reported them)
            <textarea required value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </label>
          {err && <p className="mdp-error" role="alert">{err}</p>}
          <div className="adm-q-submit">
            <Button type="submit" variant="primary" className={action?.tone === "danger" ? "ui-btn--danger" : undefined} loading={busy} disabled={!action || !note.trim()}>
              {action ? action.label : "Choose a decision"}
            </Button>
          </div>
        </form>
      )}
    </article>
  );
}
