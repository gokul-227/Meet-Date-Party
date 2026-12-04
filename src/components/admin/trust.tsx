"use client";
// Moderation queue, age verification, payments, payouts and subscriptions (creator-admin agent).
import { useState } from "react";
import { Empty, Failure, Filter, Head, Loading, RowActions, Status, Table, money, useAdmin, when, who, type UserCard } from "./kit";

const TYPES = [["", "All"], ["POST", "Posts"], ["EVENT", "Events"], ["VENUE", "Venues"], ["COMMUNITY", "Communities"], ["USER", "Users"], ["OUTING", "Outings"], ["STORY", "Stories"], ["MESSAGE", "Messages"]] as const;
const targetHref: Record<string, (id: string) => string | null> = {
  POST: () => null,
  EVENT: (id) => `/events/${id}`,
  VENUE: (id) => `/venues/${id}`,
  COMMUNITY: (id) => `/communities/${id}`,
  USER: () => "/admin/users",
  OUTING: (id) => `/go-together/${id}`,
  STORY: () => null,
  MESSAGE: () => null,
};
type ReportRow = {
  id: string; targetType: string; targetId: string | null; reason: string; status: string; resolution: string; createdAt: string;
  reporter: UserCard; post: { id: string; preview: string; removed: boolean } | null;
};

export function AdminModeration() {
  const [status, setStatus] = useState<"OPEN" | "RESOLVED" | "DISMISSED">("OPEN");
  const [type, setType] = useState<(typeof TYPES)[number][0]>("");
  const qs = new URLSearchParams({ status, ...(type && { type }) });
  const { data, error, loading, reload } = useAdmin<{ rows: ReportRow[]; openByType: Record<string, number> }>(`admin-v2/reports?${qs}`);
  return (
    <section>
      <Head title="Content moderation" sub="One queue for reports on posts, events, venues, communities, users, outings, stories and messages. Oldest first." />
      <Filter label="Report status" value={status} options={[["OPEN", "Open"], ["RESOLVED", "Resolved"], ["DISMISSED", "Dismissed"]] as const} onChange={setStatus} />
      <Filter label="Target type" value={type} options={TYPES.map(([v, l]) => [v, data?.openByType[v] ? `${l} (${data.openByType[v]} open)` : l] as const)} onChange={setType} />
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : !data?.rows.length ? (
        <Empty>No reports here. Reports arrive when signed-in members use Report on content (API: POST /api/reports-v2).</Empty>
      ) : (
        <Table caption="Reports" head={["Target", "Reason", "Reporter", "Filed", status === "OPEN" ? "Decide" : "Outcome"]}>
          {data.rows.map((r) => {
            const href = r.targetId ? targetHref[r.targetType]?.(r.targetId) : null;
            return (
              <tr key={r.id}>
                <td>
                  <span className="mdp-badge">{r.targetType}</span>{" "}
                  {href ? <a href={href}>{r.targetId}</a> : <code>{r.targetId ?? r.post?.id ?? "—"}</code>}
                  {r.post && <div className="adm-meta">“{r.post.preview.slice(0, 120)}” {r.post.removed && "(removed)"}</div>}
                </td>
                <td className="adm-wrap">{r.reason}</td>
                <td>{who(r.reporter)}</td>
                <td>{when(r.createdAt)}</td>
                <td>
                  {status === "OPEN" ? (
                    <RowActions
                      base={`admin-v2/reports/${r.id}`}
                      onDone={reload}
                      actions={[
                        { key: "resolve", label: "Remove content", tone: "danger", extra: { action: "REMOVE_CONTENT" } },
                        { key: "resolve", label: "Suspend owner", tone: "danger", extra: { action: "SUSPEND_USER" } },
                        { key: "resolve", label: "Resolve, no action", extra: { action: "NONE" } },
                        { key: "dismiss", label: "Dismiss" },
                      ]}
                    />
                  ) : (
                    <span>{r.resolution || r.status}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      )}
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
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : !data?.rows.length ? (
        <Empty>No verifications here. Requests arrive when members or creators submit an age check; no external provider is connected yet.</Empty>
      ) : (
        <Table caption="Age verifications" head={["Member", "Method", "Submitted", "Status", "Actions"]}>
          {data.rows.map((v) => (
            <tr key={v.id}>
              <td>{who(v.user)}</td>
              <td>{v.method.replace(/_/g, " ").toLowerCase()}</td>
              <td>{when(v.createdAt)}</td>
              <td><Status value={v.status} />{v.note && <div className="adm-meta">{v.note}</div>}</td>
              <td>
                {v.status === "PENDING" ? (
                  <RowActions base={`admin-v2/age/${v.id}`} onDone={reload} actions={[{ key: "approve", label: "Approve", tone: "primary" }, { key: "reject", label: "Reject", tone: "danger" }]} />
                ) : "Reviewed"}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}

type PayRow = { id: string; kind: string; amountCents: number; currency: string; status: string; provider: string; payer: UserCard; payee: UserCard; createdAt: string };
export function AdminPayments() {
  const [kind, setKind] = useState<"" | "SUBSCRIPTION" | "PPV" | "TIP">("");
  const { data, error, loading, reload } = useAdmin<{ rows: PayRow[]; mode: string }>("admin-v2/payments?take=100");
  const rows = data?.rows.filter((r) => !kind || r.kind === kind) ?? [];
  return (
    <section>
      <Head title="Payments" sub="Subscriptions, pay-per-view and tips. Sandbox only: no real money moves." />
      {data && <p className="adm-note" role="note">Payment mode: <strong>{data.mode}</strong>. Real payments need the owner&apos;s provider-compliance approval (docs/program/TRUST_AND_SAFETY.md).</p>}
      <Filter label="Payment type" value={kind} options={[["", "All"], ["SUBSCRIPTION", "Subscriptions"], ["PPV", "Pay-per-view"], ["TIP", "Tips"]] as const} onChange={setKind} />
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : !rows.length ? (
        <Empty>No transactions yet. They appear when members subscribe, unlock posts or tip creators in sandbox mode.</Empty>
      ) : (
        <Table caption="Transactions" head={["Type", "Amount", "Status", "Payer", "Creator", "Created"]}>
          {rows.map((r) => (
            <tr key={r.kind + r.id}>
              <td>{r.kind}</td>
              <td>{money(r.amountCents, r.currency)}</td>
              <td><Status value={r.status} /></td>
              <td>{who(r.payer)}</td>
              <td>{who(r.payee)}</td>
              <td>{when(r.createdAt)}</td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}

type PayoutRow = { id: string; amountCents: number; currency: string; status: string; createdAt: string; user: UserCard };
export function AdminPayouts() {
  const [status, setStatus] = useState<"PENDING_REVIEW" | "APPROVED" | "REJECTED" | "">("PENDING_REVIEW");
  const { data, error, loading, reload } = useAdmin<{ rows: PayoutRow[] }>(`admin-v2/payouts?${status ? "status=" + status : ""}`);
  return (
    <section>
      <Head title="Payouts" sub="Creators request payouts of their available net earnings. Approval records the decision; sandbox mode sends no funds." />
      <Filter label="Status" value={status} options={[["PENDING_REVIEW", "Pending review"], ["APPROVED", "Approved"], ["REJECTED", "Rejected"], ["", "All"]] as const} onChange={setStatus} />
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : !data?.rows.length ? (
        <Empty>No payout requests here. Creators request payouts from their earnings panel.</Empty>
      ) : (
        <Table caption="Payouts" head={["Creator", "Amount", "Requested", "Status", "Actions"]}>
          {data.rows.map((p) => (
            <tr key={p.id}>
              <td>{who(p.user)}</td>
              <td>{money(p.amountCents, p.currency)}</td>
              <td>{when(p.createdAt)}</td>
              <td><Status value={p.status} /></td>
              <td>
                {p.status === "PENDING_REVIEW" ? (
                  <RowActions base={`admin-v2/payouts/${p.id}`} onDone={reload} actions={[{ key: "approve", label: "Approve", tone: "primary" }, { key: "reject", label: "Reject", tone: "danger" }]} />
                ) : "Reviewed"}
              </td>
            </tr>
          ))}
        </Table>
      )}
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
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : !data?.rows.length ? (
        <Empty>No subscriptions yet. They appear when members subscribe to creators.</Empty>
      ) : (
        <Table caption="Subscriptions" head={["Subscriber", "Creator", "Price", "Status", "Period ends", "Renews"]}>
          {data.rows.map((s) => (
            <tr key={s.id}>
              <td>{who(s.subscriber)}</td>
              <td>{who(s.creator)}</td>
              <td>{money(s.priceCents, s.currency)}</td>
              <td><Status value={s.status} /></td>
              <td>{when(s.currentPeriodEnd)}</td>
              <td>{s.renew ? "Yes" : "No"}</td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}
