"use client";
// Unified moderation queue: one read-only list over the three report stores (src/lib/admin/queue.ts).
// Each row links to the screen that acts on it; this view never changes a report.
import { Head, Empty, Failure, Loading, Select, Status, Table, Toolbar, useAdmin, when } from "./kit";
import { useState } from "react";
import type { QueueRow } from "@/lib/admin/queue";

type Data = { rows: QueueRow[]; datingAvailable: boolean; openSocialByType: Record<string, number>; openDating: number };
const SOURCE_LABEL: Record<string, string> = { legacy: "Post report (legacy)", social: "Social report", dating: "Dating safety" };

export function AdminQueue() {
  const [status, setStatus] = useState("OPEN");
  const [source, setSource] = useState("");
  const { data, error, reload } = useAdmin<Data>(`console/queue?status=${status}${source ? `&source=${source}` : ""}`);
  return (
    <section>
      <Head title="Moderation queue" sub="Every report store in one list, newest first. Open a row's screen to act on it." />
      <Toolbar>
        <Select label="Status" value={status} onChange={setStatus} options={[["OPEN", "Open"], ["ALL", "All statuses"]]} />
        <Select label="Source" value={source} onChange={setSource} options={[["", "All sources"], ["social", "Social reports"], ["legacy", "Post reports (legacy)"], ["dating", "Dating safety"]]} />
      </Toolbar>
      {error ? <Failure error={error} retry={reload} /> : !data ? <Loading /> : (
        <>
          {!data.datingAvailable && (!source || source === "dating") && (
            <p className="adm-note" role="status">Dating reports are not available here (dating database not configured or unreachable). Use the dating admin directly.</p>
          )}
          {data.rows.length === 0 ? <Empty title={status === "OPEN" ? "No open reports" : "No reports"}>Nothing is waiting for review.</Empty> : (
            <Table caption="Reports from all stores" head={["Received", "Source", "Target", "Reason", "Reporter", "Status", ""]}>
              {data.rows.map((r) => (
                <tr key={r.key}>
                  <td>{when(r.createdAt)}</td>
                  <td>{SOURCE_LABEL[r.source]}</td>
                  <td><Status value={r.targetType} />{r.targetId && <><br /><code className="mdp-muted">{r.targetId.slice(0, 14)}</code></>}</td>
                  <td><span className="adm-clip">{r.category ? `[${r.category}] ` : ""}{r.reason}</span></td>
                  <td>{r.reporter ?? "—"}</td>
                  <td><Status value={r.status} /></td>
                  <td><a className="ui-btn ui-btn--sm" href={r.actionHref}>Review</a></td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}
    </section>
  );
}
