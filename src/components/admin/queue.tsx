"use client";
import { Appeals } from "../appeals";
// Unified moderation queue: one read-only list over the three report stores (src/lib/admin/queue.ts).
// Each row links to the screen that acts on it; this view never changes a report.
import { Can, Head, Empty, Failure, Kpi, Loading, Monogram, Select, Status, Table, Toolbar, useAdmin, when, words } from "./kit";
import { Button } from "@/components/ui";
import { useState } from "react";
import type { QueueRow } from "@/lib/admin/queue";

type Data = { rows: QueueRow[]; datingAvailable: boolean; openSocialByType: Record<string, number>; openDating: number };
const SOURCE_LABEL: Record<string, string> = { legacy: "Post report (legacy)", social: "Social report", dating: "Dating safety" };

export function AdminQueue() {
  const [status, setStatus] = useState("OPEN");
  const [source, setSource] = useState("");
  const { data, error, reload, loading } = useAdmin<Data>(`console/queue?status=${status}${source ? `&source=${source}` : ""}`);
  return (
    <section>
      <Head title="Moderation queue" sub="Up to 100 recent reports. Choose Review to take action." />
      <Can p="reports.manage"><Appeals review /></Can>
      <Toolbar>
        <Select
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            ["OPEN", "Open"],
            ["ALL", "All statuses"],
          ]}
        />
        <Select
          label="Source"
          value={source}
          onChange={setSource}
          options={[
            ["", "All sources"],
            ["social", "Social reports"],
            ["legacy", "Post reports (legacy)"],
            ["dating", "Dating safety"],
          ]}
        />
      </Toolbar>
      {loading ? (
        <Loading />
      ) : error ? (
        <Failure error={error} retry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <div className="adm-kpi-grid">
            <Kpi
              accent="red"
              label="Reports shown"
              value={data.rows.length}
              tone={data.rows.length ? "warn" : "ok"}
              hint={status === "OPEN" ? "Open items from available sources" : "Across all statuses"}
            />
            <Kpi
              accent="purple"
              label="Open social reports"
              value={Object.values(data.openSocialByType ?? {}).reduce((s, n) => s + n, 0)}
              tone={Object.values(data.openSocialByType ?? {}).reduce((s, n) => s + n, 0) ? "warn" : "ok"}
            />
            <Kpi
              accent="pink"
              label="Open dating safety"
              value={data.datingAvailable ? data.openDating : "—"}
              tone={data.datingAvailable && data.openDating ? "warn" : undefined}
              hint={data.datingAvailable ? "From the dating service" : "Dating database unavailable"}
            />
          </div>
          {!data.datingAvailable && (!source || source === "dating") && (
            <p className="adm-note" role="status">
              Dating reports are not available here (dating database not configured or unreachable). Open Dating safety once the service is back.
            </p>
          )}
          <Table caption="Reports from all stores" head={["Received", "Source", "Target", "Reason", "Reporter", "Status", "Actions"]}>
            {!data.rows.length ? (
              <tr>
                <td colSpan={7} className="adm-empty-cell">
                  <Empty title={status === "OPEN" ? "No open reports" : "No reports"}>
                    <button className="adm-link" onClick={reload}>
                      Refresh queue
                    </button>
                  </Empty>
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.key}>
                  <td data-sort={r.createdAt ?? ""}>{when(r.createdAt)}</td>
                  <td>{SOURCE_LABEL[r.source]}</td>
                  <td>
                    <Status value={r.targetType} /> {r.priority && <Status value="PRIORITY" />}
                    <div className="adm-meta">{r.targetLabel}</div>
                  </td>
                  <td>
                    <span className="adm-clip">
                      {r.category ? `${words(r.category)}: ` : ""}
                      {r.reason}
                    </span>
                  </td>
                  <td>{r.reporter ? <span className="adm-identity"><Monogram label={r.reporter} />{r.reporter}</span> : "—"}</td>
                  <td>
                    <Status value={r.status} />
                  </td>
                  <td>
                    <Button size="sm" variant="primary" href={r.actionHref} aria-label={`Review: ${r.targetLabel}`}>
                      Review
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </Table>
        </>
      )}
    </section>
  );
}
