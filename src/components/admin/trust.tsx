"use client";
// Moderation queue, age verification, payments, payouts and subscriptions (creator-admin agent).
import Link from "next/link";
import { useState } from "react";
import { Empty, Failure, Filter, Head, Kpi, Loading, Monogram, RowActions, Status, Table, money, useAdmin, when, who, words, type Action, type UserCard } from "./kit";

const TYPES = [["", "All"], ["POST", "Posts"], ["EVENT", "Events"], ["VENUE", "Venues"], ["COMMUNITY", "Communities"], ["USER", "Users"], ["OUTING", "Outings"], ["STORY", "Stories"], ["MESSAGE", "Messages"], ["COMMENT", "Comments"], ["WEBPOST", "From the web"]] as const;
const OUTCOME: Record<string, string> = { REMOVE_CONTENT: "Content removed", SUSPEND_USER: "Owner suspended", NONE: "Resolved, no action", DISMISSED: "Dismissed" };
function Identity({ user }: { user: UserCard | undefined }) {
  return user ? <span className="adm-identity"><Monogram label={user.name || user.username} /><span>{who(user)}</span></span> : "—";
}

type ReportRow = {
  id: string; targetType: string; targetId: string | null; reason: string; status: string; resolution: string; createdAt: string;
  priority: boolean;
  target: { label: string; href: string | null; owner: string | null } | null;
  reporter: UserCard; post: { id: string; preview: string; removed: boolean } | null;
};

export function ReportsEmpty({ filtered, reset, reload }: {
  filtered: boolean;
  reset: () => void;
  reload: () => void;
}) {
  return (
    <Empty title={filtered ? "No reports match these filters" : "No open social reports"}>
      <div className="adm-actions">
        {filtered
          ? <button className="ui-btn ui-btn--secondary" onClick={reset}>Show all open reports</button>
          : <Link className="ui-btn ui-btn--secondary" href="/admin/queue">Check the moderation queue</Link>}
        <button className="ui-btn ui-btn--secondary" onClick={reload}>Refresh</button>
      </div>
    </Empty>
  );
}

const removalLabels: Record<string, string> = {
  EVENT: "Cancel and unlist event", VENUE: "Hide venue", OUTING: "Cancel outing",
  STORY: "Expire story", MESSAGE: "Remove message contents", COMMENT: "Delete comment",
  POST: "Remove post", COMMUNITY: "Remove community",
};

export function reportActions(type: string, target?: string): Action[] {
  const actions: Action[] = [];
  if (removalLabels[type]) {
    actions.push({
      key: "resolve", label: removalLabels[type], tone: "danger", extra: { action: "REMOVE_CONTENT" },
      consequence: type === "MESSAGE" ? "This replaces the text and detaches any media. You cannot undo this here."
        : type === "COMMENT" ? "This permanently deletes the comment." : "This closes the report. You cannot undo the decision from this queue.",
    });
  }
  actions.push(
    {
      key: "resolve", label: type === "USER" ? "Suspend account" : "Suspend owner", tone: "danger",
      extra: { action: "SUSPEND_USER" },
      consequence: `${type === "USER" && target ? target : "The owner"} will be signed out on every device and cannot sign in until reinstated in Members. They can see your reason and appeal.`,
    },
    { key: "resolve", label: "Resolve, no action", extra: { action: "NONE" }, consequence: "Close the report without changing the account or content." },
    { key: "dismiss", label: "Dismiss", consequence: "Close the report and tell the reporter no action was needed." },
  );
  return actions;
}

export function AdminModeration() {
  const [status, setStatus] = useState<"OPEN" | "RESOLVED" | "DISMISSED">("OPEN");
  const [type, setType] = useState<(typeof TYPES)[number][0]>("");
  const qs = new URLSearchParams({ status, ...(type && { type }) });
  const { data, error, loading, reload } = useAdmin<{ rows: ReportRow[]; openByType: Record<string, number> }>(`admin-v2/reports?${qs}`);
  const openTotal = Object.values(data?.openByType ?? {}).reduce((s, n) => s + n, 0);
  return (
    <section>
      <Head title="Social reports" sub="One queue for reports on posts, events, venues, communities, users, outings, stories and messages. Oldest first." accent="red" />
      {data && (
        <div className="adm-kpi-grid">
          <Kpi accent="red" label="Open reports" value={openTotal} tone={openTotal ? "warn" : "ok"} />
          <Kpi accent="blue" label="Showing now" value={data.rows.length} hint={`Status: ${status.toLowerCase()}`} />
        </div>
      )}
      <Filter label="Report status" value={status} options={[["OPEN", "Open"], ["RESOLVED", "Resolved"], ["DISMISSED", "Dismissed"]] as const} onChange={setStatus} />
      <Filter label="Target type" value={type} options={TYPES.map(([v, l]) => [v, data?.openByType[v] ? `${l} (${data.openByType[v]} open)` : l] as const)} onChange={setType} />
      <Table caption="Reports" head={["Target", "Reason", "Reporter", "Filed", status === "OPEN" ? "Decide" : "Outcome"]}>
        {loading || error || !data?.rows.length ? (
          <tr><td className="adm-empty-cell" colSpan={5}>
            {loading ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
              <ReportsEmpty
                filtered={status !== "OPEN" || type !== ""}
                reset={() => { setStatus("OPEN"); setType(""); }}
                reload={reload}
              />
            )}
          </td></tr>
        ) : data.rows.map((r) => {
            return (
              <tr key={r.id}>
                <td>
                  <Status value={r.targetType} /> {r.priority && <Status value="PRIORITY" />}
                  <div className="adm-report-target">
                    {!r.target ? "No longer available" : r.target.href ? <a href={r.target.href} target="_blank" rel="noreferrer">{r.target.label}</a> : r.target.label}
                  </div>
                  {r.target?.owner && r.targetType !== "USER" && <div className="adm-meta">by @{r.target.owner}{r.post?.removed && " · already removed"}</div>}
                </td>
                <td className="adm-wrap">{r.reason}</td>
                <td><Identity user={r.reporter} /></td>
                <td data-sort={r.createdAt ?? ""}>{when(r.createdAt)}</td>
                <td>
                  {status === "OPEN" ? (
                    <RowActions
                      need="reports.manage"
                      base={`admin-v2/reports/${r.id}`}
                      onDone={reload}
                      actions={reportActions(r.targetType, r.target?.label)}
                    />
                  ) : (
                    (() => {
                      // "REMOVE_CONTENT: note from staff"
                      const [, action, note] = /^([A-Z_]+)(?:: ([\s\S]*))?$/.exec(r.resolution) ?? [];
                      return <>{action === "REMOVE_CONTENT" && r.targetType === "USER" ? "Account suspended" : action ? OUTCOME[action] ?? words(action) : r.resolution || words(r.status)}{note && <div className="adm-meta">{note}</div>}</>;
                    })()
                  )}
                </td>
              </tr>
            );
          })}
      </Table>
    </section>
  );
}

type AgeRow = { id: string; method: string; status: string; note: string; createdAt: string; user: UserCard };
export function AdminAge() {
  const [status, setStatus] = useState<"PENDING" | "APPROVED" | "REJECTED">("PENDING");
  const { data, error, loading, reload } = useAdmin<{ rows: AgeRow[] }>(`admin-v2/age?status=${status}`);
  return (
    <section>
      <Head title="Age verification" sub="All members self-declare 18+ at registration. This queue holds additional checks (document review or provider results)." />
      <Filter label="Status" value={status} options={[["PENDING", "Pending"], ["APPROVED", "Approved"], ["REJECTED", "Rejected"]] as const} onChange={setStatus} />
      <Table caption="Age verifications" head={["Member", "Method", "Submitted", "Status", "Actions"]}>
        {loading || error || !data?.rows.length ? (
          <tr><td className="adm-empty-cell" colSpan={5}>
            {loading ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
              <Empty title="No age checks here">Requests arrive when members or creators submit an age check. No outside checking service is connected yet. <button className="adm-link" onClick={reload}>Refresh</button></Empty>
            )}
          </td></tr>
        ) : data.rows.map((v) => (
            <tr key={v.id}>
              <td><Identity user={v.user} /></td>
              <td>{v.method.replace(/_/g, " ").toLowerCase()}</td>
              <td data-sort={v.createdAt ?? ""}>{when(v.createdAt)}</td>
              <td><Status value={v.status} />{v.note && <div className="adm-meta">{v.note}</div>}</td>
              <td>
                {v.status === "PENDING" ? (
                  <RowActions need="content.moderate" base={`admin-v2/age/${v.id}`} onDone={reload} actions={[{ key: "approve", label: "Approve", tone: "primary" }, { key: "reject", label: "Reject", tone: "danger" }]} />
                ) : "Reviewed"}
              </td>
            </tr>
          ))}
      </Table>
    </section>
  );
}

type PayoutRow = { id: string; amountCents: number; currency: string; status: string; createdAt: string; user: UserCard };
export function AdminPayouts() {
  const [status, setStatus] = useState<"PENDING_REVIEW" | "APPROVED" | "REJECTED" | "">("PENDING_REVIEW");
  const { data, error, loading, reload } = useAdmin<{ rows: PayoutRow[] }>(`admin-v2/payouts?${status ? "status=" + status : ""}`);
  return (
    <section>
      <Head title="Payouts" sub="Creators ask to be paid their earnings. While billing is off, approval records the decision and no money moves." />
      <Filter label="Status" value={status} options={[["PENDING_REVIEW", "Pending review"], ["APPROVED", "Approved"], ["REJECTED", "Rejected"], ["", "All"]] as const} onChange={setStatus} />
      <Table caption="Payouts" head={["Creator", "Amount", "Requested", "Status", "Actions"]}>
        {loading || error || !data?.rows.length ? (
          <tr><td className="adm-empty-cell" colSpan={5}>
            {loading ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
              <Empty title={status === "PENDING_REVIEW" ? "No payout requests waiting" : "No payout requests here"}>Creators ask from their earnings page. {status !== "" && <button className="adm-link" onClick={() => setStatus("")}>Show all requests</button>}</Empty>
            )}
          </td></tr>
        ) : data.rows.map((p) => (
            <tr key={p.id}>
              <td><Identity user={p.user} /></td>
              <td>{money(p.amountCents, p.currency)}</td>
              <td data-sort={p.createdAt ?? ""}>{when(p.createdAt)}</td>
              <td><Status value={p.status} /></td>
              <td>
                {p.status === "PENDING_REVIEW" ? (
                  <RowActions need="billing.manage" base={`admin-v2/payouts/${p.id}`} onDone={reload} actions={[{ key: "approve", label: "Approve", tone: "primary" }, { key: "reject", label: "Reject", tone: "danger" }]} />
                ) : "Reviewed"}
              </td>
            </tr>
          ))}
      </Table>
    </section>
  );
}

type SubRow = { id: string; status: string; priceCents: number; currency: string; currentPeriodEnd: string | null; renew: boolean; subscriber: UserCard; creator: UserCard; updatedAt: string };
export function AdminSubscriptions() {
  const [status, setStatus] = useState<"" | "ACTIVE" | "PENDING" | "CANCELED" | "EXPIRED">("");
  const { data, error, loading, reload } = useAdmin<{ rows: SubRow[]; counts: Record<string, number> }>(`admin-v2/subscriptions?${status ? "status=" + status : ""}`);
  const label = (v: string, l: string) => (data?.counts[v] !== undefined ? `${l} (${data.counts[v]})` : l);
  return (
    <section>
      <Head title="Subscriptions" sub="Creator subscriptions (sandbox). Refunds are handled by members from /subscriptions." />
      <Filter label="Status" value={status} options={[["", "All"], ["ACTIVE", label("ACTIVE", "Active")], ["PENDING", label("PENDING", "Pending")], ["CANCELED", label("CANCELED", "Canceled")], ["EXPIRED", label("EXPIRED", "Expired")]] as const} onChange={setStatus} />
      <Table caption="Subscriptions" head={["Subscriber", "Creator", "Price", "Status", "Period ends", "Renews"]}>
        {loading || error || !data?.rows.length ? (
          <tr><td className="adm-empty-cell" colSpan={6}>
            {loading ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
              <Empty title="No subscriptions yet">They appear when members subscribe to creators. <button className="adm-link" onClick={reload}>Refresh</button></Empty>
            )}
          </td></tr>
        ) : data.rows.map((s) => (
            <tr key={s.id}>
              <td><Identity user={s.subscriber} /></td>
              <td><Identity user={s.creator} /></td>
              <td>{money(s.priceCents, s.currency)}</td>
              <td><Status value={s.status} /></td>
              <td data-sort={s.currentPeriodEnd ?? ""}>{when(s.currentPeriodEnd)}</td>
              <td>{s.renew ? "Yes" : "No"}</td>
            </tr>
          ))}
      </Table>
    </section>
  );
}
