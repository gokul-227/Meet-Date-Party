"use client";
// Users (directory with search/filter/sort/paging, bulk actions, CSV export, detail drawer) and Staff (tiers).
// Emails arrive masked from the API; "Show" calls the audited reveal endpoint. Buttons are hidden by permission,
// and every action is re-checked server-side (src/lib/admin/permissions.ts).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Download } from "lucide-react";
import "./person.css";
import { Button } from "@/components/ui";
import { adminPost, type ConfirmSpec, download, Failure, Head, Kpi, ListBody, Loading, Masked, Monogram, Search, Select, Status, Table, Toolbar, useAdmin, useConfirm, useList, usePerms, when, money, actionWords } from "./kit";

type U = { id: string; username: string; name: string; email: string; role: string; staffRole: string | null; suspended: boolean; emailVerifiedAt: string | null; createdAt: string; _count?: { sessions: number; posts: number } };
type Detail = {
  user: U & { creator: { verification: string } | null; oauthAccounts: { provider: string }[]; _count: Record<string, number> };
  lastSession: { createdAt: string } | null;
  entitlements: { subscriptions: { id: string; status: string; priceCents: number; currency: string; currentPeriodEnd: string | null; creator: { username: string } }[]; purchases: { id: string; amountCents: number; currency: string; status: string }[]; tips: number; activeSubscribers: number };
  reportsAgainst: number;
  audits: { id: string; action: string; detail: string; createdAt: string; actor: { username: string } | null }[];
  slackLinks: number;
  datingAgeLockedAt: string | null;
  suspension: { reason: string; since: string; by: string | null; appeal: string | null; appealedAt: string | null; decision: string | null } | null;
};

const TIERS = [["SUPPORT", "Support (read, tickets, sign-outs)"], ["MODERATOR", "Moderator (+ suspend, content, reports)"], ["ADMIN", "Admin (+ billing, platform, data, delete)"], ["OWNER", "Owner (+ manage staff)"]] as const;
const roleLabel = (u: Pick<U, "role" | "staffRole">) => (u.role === "ADMIN" ? `STAFF · ${u.staffRole ?? "ADMIN"}` : u.role);

/** What each action did, said on the page once it is done. */
const DONE: Record<string, string> = {
  suspend: "Suspended and signed out everywhere. They see your reason when they try to sign in, and can appeal.",
  unsuspend: "Suspension lifted. They can sign in again.",
  signout: "Signed out everywhere. They can sign in again with an email code.",
  "clear-profile": "Profile cleared. They can edit it again.",
  "dating-unlock": "Dating unlocked. It is in the audit log.",
  role: "Role changed. It is in the audit log.",
  "revoke-subscription": "Subscription revoked. It will not renew.",
  delete: "Account deleted.",
};

/** One member's page: who they are, whether and why they are suspended, what staff can do, and what staff have done. */
function PersonDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { data, error, reload } = useAdmin<Detail>(`console/users/${id}`);
  const [said, setSaid] = useState("");
  const pending = useRef("");
  const { ask: confirmAsk, dialog } = useConfirm(() => { setSaid(pending.current); reload(); onChanged(); });
  const ask = (spec: ConfirmSpec) => { pending.current = DONE[spec.path.split("/").pop() ?? ""] ?? "Done."; setSaid(""); confirmAsk(spec); };
  const perms = usePerms();
  const [role, setRole] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const loaded = !!data;
  useEffect(() => { if (loaded) heading.current?.focus(); }, [loaded, id]);
  const back = <Button variant="ghost" className="adm-q-back" href="/admin/users" icon={<ArrowLeft size={16} aria-hidden="true" />}>All people</Button>;
  if (error) return <section className="adm-person">{back}<Failure error={error} retry={reload} /></section>;
  if (!data) return <section className="adm-person">{back}<Loading /></section>;
  const u = data.user;
  const base = `console/users/${u.id}`;
  const staff = u.role === "ADMIN";
  const self = perms.me === u.id;
  const s = data.suspension;
  const roleOptions: [string, string][] = [["", "Change role…"], ["SUBSCRIBER", "Subscriber"], ["CREATOR", "Creator"]];
  if (perms.can("staff.manage")) for (const [t, l] of TIERS) roleOptions.push([`ADMIN:${t}`, `Staff: ${l}`]);
  const subs = data.entitlements.subscriptions;
  return (
    <section className="adm-person" aria-labelledby="person-name">
      {back}
      <header className="adm-person-head">
        <Monogram label={u.name || u.username} size="lg" />
        <div>
          <h1 id="person-name" ref={heading} tabIndex={-1}>{u.name || `@${u.username}`}</h1>
          <p className="mdp-muted">@{u.username} · joined {when(u.createdAt)}</p>
          <div className="adm-badges"><Status value={roleLabel(u)} /> <Status value={u.suspended ? "SUSPENDED" : "ACTIVE"} /></div>
        </div>
      </header>
      {s && (
        <div className="adm-person-alert" role="note" aria-label="Suspension">
          <p><strong>Suspended since {when(s.since)}{s.by ? ` by @${s.by}` : ""}.</strong> {s.reason ? <>Reason they see: <q>{s.reason}</q></> : "No reason was written."}</p>
          {s.appeal && <p>Their appeal{s.appealedAt ? ` (${when(s.appealedAt)})` : ""}: <q>{s.appeal}</q> {!s.decision && <Link className="adm-link" href="/admin/queue">Decide it in the queue</Link>}</p>}
        </div>
      )}
      {data.datingAgeLockedAt && <p className="adm-person-alert" role="note">Dating is locked since {when(data.datingAgeLockedAt)}: they gave a birth date under 18.</p>}
      {said && <p className="adm-note adm-q-done" role="status"><CheckCircle2 size={16} aria-hidden="true" /> {said}</p>}
      {self ? <p className="mdp-muted">This is your own account. Another staff member has to change it.</p> : (
        <div className="adm-person-actions" role="group" aria-label="Actions">
          {perms.can("users.suspend") && (u.suspended
            ? <Button size="sm" variant="primary" onClick={() => ask({ title: `Unsuspend @${u.username}?`, consequences: ["They can sign in again.", "Their content becomes visible again where it was not removed separately."], path: `${base}/unsuspend`, reason: "required", label: "Unsuspend" })}>Unsuspend</Button>
            : <Button size="sm" className="ui-btn--danger" onClick={() => ask({ title: `Suspend @${u.username}?`, consequences: ["All their sessions end now, on every device.", "They cannot sign in until unsuspended.", "They see the reason you write here when they try to sign in, and can appeal. Do not name who reported them.", "Nothing is deleted; this is reversible."], path: `${base}/suspend`, danger: true, reason: "required", label: "Suspend account" })}>Suspend</Button>)}
          {perms.can("users.signout") && <Button size="sm" disabled={!u._count.sessions} onClick={() => ask({ title: `Sign @${u.username} out everywhere?`, consequences: [`Ends ${u._count.sessions} active session(s).`, "They can sign in again with an email code."], path: `${base}/signout`, label: "Sign out" })}>Sign out everywhere</Button>}
          {perms.can("content.moderate") && <Button size="sm" onClick={() => ask({ title: `Clear @${u.username}'s profile?`, consequences: ["Removes their profile photo and creator cover.", "Resets their display name to the handle and empties bio, headline, company and profession.", "The account stays active; they can edit their profile again."], path: `${base}/clear-profile`, label: "Clear profile" })}>Clear profile</Button>}
          {perms.can("users.suspend") && data.datingAgeLockedAt && <Button size="sm" onClick={() => ask({ title: `Unlock dating for @${u.username}?`, consequences: ["They entered a birth date under 18 when setting up dating.", "Only unlock after checking the date was a mistake and they are an adult.", "They can set up a dating profile again; the unlock is recorded in the audit log."], path: `${base}/dating-unlock`, danger: true, reason: "required", label: "Unlock dating" })}>Unlock dating</Button>}
        </div>
      )}
      <div className="adm-person-grid">
        <section className="adm-person-card" aria-labelledby="p-account">
          <h2 id="p-account">Account</h2>
          <dl className="adm-dl">
            <dt>Email</dt><dd><Masked value={u.email} reveal={perms.can("users.pii") ? `${base}/reveal` : undefined} label="email" /></dd>
            <dt>Email verified</dt><dd>{when(u.emailVerifiedAt)}</dd>
            <dt>Last sign-in</dt><dd>{when(data.lastSession?.createdAt)}</dd>
            <dt>Signed in on</dt><dd>{u._count.sessions === 1 ? "1 device" : `${u._count.sessions} devices`}</dd>
            <dt>Sign-in methods</dt><dd>Email code{u.oauthAccounts.map((o) => `, ${o.provider}`).join("")}</dd>
            <dt>User id</dt><dd><code>{u.id}</code></dd>
          </dl>
        </section>
        <section className="adm-person-card" aria-labelledby="p-activity">
          <h2 id="p-activity">Activity</h2>
          <dl className="adm-dl">
            <dt>Content</dt><dd>{u._count.posts} posts · {u._count.comments} comments · {u._count.eventsCreated} events · {u._count.communitiesOwned} communities</dd>
            <dt>Reports about them</dt><dd>{data.reportsAgainst}</dd>
            <dt>Creator</dt><dd>{u.creator?.verification ?? "No"}</dd>
            <dt>Slack links</dt><dd>{data.slackLinks}</dd>
          </dl>
        </section>
        <section className="adm-person-card" aria-labelledby="p-money">
          <h2 id="p-money">Money</h2>
          <p className="mdp-muted">{data.entitlements.activeSubscribers} active subscribers · {data.entitlements.tips} tips sent · {data.entitlements.purchases.length} pay-per-view purchases · {subs.length} subscriptions held</p>
          {subs.length > 0 && (
            <Table caption="Subscriptions held" filterBy="Status" head={["Creator", "Status", "Price", "Renews", "Actions"]}>
              {subs.map((x) => (
                <tr key={x.id}>
                  <td>@{x.creator.username}</td><td><Status value={x.status} /></td><td>{money(x.priceCents, x.currency)}</td><td data-sort={x.currentPeriodEnd ?? ""}>{when(x.currentPeriodEnd)}</td>
                  <td>{x.status === "ACTIVE" && perms.can("billing.manage") && <Button size="sm" onClick={() => ask({ title: "Revoke this subscription?", consequences: [`@${u.username} loses access to @${x.creator.username}'s content now.`, "It will not renew.", "No money is refunded; refunds are issued in Billing."], path: `${base}/revoke-subscription`, body: { subscriptionId: x.id }, danger: true, reason: "required", label: "Revoke" })}>Revoke</Button>}</td>
                </tr>
              ))}
            </Table>
          )}
        </section>
        <section className="adm-person-card" aria-labelledby="p-history">
          <h2 id="p-history">What staff did</h2>
          <ul className="adm-timeline">
            {data.audits.length ? data.audits.map((a) => <li key={a.id}><time>{when(a.createdAt)}</time> <strong title={a.action}>{actionWords(a.action)}</strong> by {a.actor ? `@${a.actor.username}` : "system"} <span className="mdp-muted">{a.detail}</span></li>) : <li className="mdp-muted">No staff actions on this account.</li>}
          </ul>
        </section>
      </div>
      {!self && ((perms.can("users.role") || perms.can("staff.manage")) || (perms.can("users.delete") && !staff)) && (
        <section className="adm-person-card adm-person-rare" aria-labelledby="p-role">
          <h2 id="p-role">Role and deletion</h2>
          <div className="adm-actions adm-wrap">
            {(perms.can("users.role") || perms.can("staff.manage")) && (
              <Select label="New role" value={role} options={roleOptions} onChange={(v) => {
                setRole("");
                if (!v) return;
                const [r, tier] = v.split(":");
                const consequences = tier
                  ? [`Grants staff console access with the ${tier} permission set.`, "They can reach the admin host and its APIs.", "Recorded in the audit log and posted to the security channel."]
                  : staff
                    ? ["Removes staff console access immediately.", "Unlinks their Slack /mdp identity.", r === "SUBSCRIBER" ? "Their creator subscriptions stop renewing." : "They keep a normal account."]
                    : r === "SUBSCRIBER" ? ["Their creator subscriptions are cancelled and stop renewing.", "They can no longer post as a creator."] : ["They can apply to post as a creator."];
                ask({ title: tier ? `Make @${u.username} staff (${tier})?` : `Change @${u.username} to ${r}?`, consequences, path: `${base}/role`, body: { role: r, ...(tier ? { staffRole: tier } : {}) }, danger: !!tier || staff, reason: "required", label: "Change role", stepUp: !!tier || staff });
              }} />
            )}
            {perms.can("users.delete") && !staff && (
              <Button size="sm" className="ui-btn--danger" onClick={() => ask({
                title: `Delete @${u.username}?`,
                consequences: ["Personal data is anonymised and their media files are deleted from storage.", "Payments and reports are kept, anonymised, for accounting and safety records.", "All sessions end. This cannot be undone.", "If you only need to stop them, suspend instead."],
                path: `${base}/delete`, danger: true, reason: "required", typeToConfirm: "DELETE", label: "Delete account", stepUp: true,
              })}>Delete account…</Button>
            )}
          </div>
        </section>
      )}
      {dialog}
    </section>
  );
}

type BulkResult = { results?: { id: string; ok: boolean; error?: string }[] };
/** What a bulk action did, naming every account it could not change and why. */
export function bulkSummary(result: BulkResult, rows: { id: string; username: string }[]) {
  const all = result?.results ?? [];
  const failed = all.filter((r) => !r.ok);
  const done = all.length - failed.length;
  const name = (id: string) => { const u = rows.find((r) => r.id === id); return u ? `@${u.username}` : id; };
  const text = `Done for ${done} ${done === 1 ? "account" : "accounts"}.`;
  return failed.length ? `${text} Not changed: ${failed.map((r) => `${name(r.id)} (${(r.error || "failed").replace(/\.$/, "")})`).join(", ")}.` : text;
}

export function AdminUsers({ query = "" }: { query?: string }) {
  const list = useList<U>("console/users", { q: query });
  const perms = usePerms();
  // A person opens on their own page (/admin/users?open=<id>), so tickets, events and the audit log can link to it.
  const open = useSearchParams().get("open");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState("");
  const { ask, dialog } = useConfirm((result) => { setMsg(bulkSummary(result as BulkResult, list.data?.rows ?? [])); setSel(new Set()); list.reload(); });
  const rows = list.loading || list.error ? [] : list.data?.rows ?? [];
  const allOn = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const accounts = sel.size === 1 ? "1 account" : `${sel.size} accounts`;
  const bulk = (action: "suspend" | "unsuspend" | "signout") => ask({
    title: `${action === "signout" ? "Sign out" : action === "suspend" ? "Suspend" : "Unsuspend"} ${accounts}?`,
    consequences: action === "suspend"
      ? [`${accounts} will be suspended and signed out everywhere.`, "Each member sees the reason you write here when they try to sign in, and can appeal. Do not name who reported them.", "Staff accounts in the selection are skipped unless you are an owner.", "Each account gets its own audit row."]
      : action === "unsuspend" ? [`${accounts} can sign in again.`, "Each account gets its own audit row."]
      : [`Every session of ${accounts} ends.`, "Each account gets its own audit row."],
    path: "console/users/bulk", body: { ids: [...sel], action }, danger: action === "suspend", reason: "required", label: "Apply to selection", stepUp: true,
  });
  async function exportCsv() {
    setMsg("");
    try {
      const { q = "", role = "", status = "", sort = "" } = list.params;
      const r = await adminPost<{ csv: string; rows: number }>("console/users/export", Object.fromEntries(Object.entries({ q, role, status, sort }).filter(([, v]) => v)));
      download(`users-${new Date().toISOString().slice(0, 10)}.csv`, r.csv);
      setMsg(`Exported ${r.rows} rows (emails masked). The export is in the audit log.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  return (
    <>
    {open && <PersonDetail id={open} onChanged={list.reload} />}
    <section hidden={!!open}>
      <Head title="People" sub="Every member account. Search by name, username, email or ID. Each time you reveal an email, it is logged." accent="green">
        {perms.can("users.export") && <Button size="sm" icon={<Download size={16} />} onClick={exportCsv}>Export CSV</Button>}
      </Head>
      {list.data && !list.error && (
        <div className="adm-kpi-grid">
          <Kpi accent="green" label="Matching accounts" value={list.data.total.toLocaleString("en-GB")} />
          <Kpi accent="blue" label="Showing on page" value={rows.length} hint={`Page ${list.data.page} of ${Math.max(1, list.data.pages)}`} />
        </div>
      )}
      <Toolbar>
        <Search label="Search users" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        <Select label="Role" value={list.params.role ?? ""} onChange={(v) => list.set("role", v)} options={[["", "All roles"], ["SUBSCRIBER", "Subscribers"], ["CREATOR", "Creators"], ["ADMIN", "Staff"]]} />
        <Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "Any status"], ["active", "Active"], ["suspended", "Suspended"], ["unverified", "Unverified email"]]} />
        <Select label="Sort" value={list.params.sort ?? ""} onChange={(v) => list.set("sort", v)} options={[["", "Newest first"], ["oldest", "Oldest first"], ["username", "Username A–Z"], ["name", "Name A–Z"]]} />
      </Toolbar>
      {msg && <p className="mdp-muted" role="status">{msg}</p>}
      {perms.can("users.suspend") && rows.length > 0 && sel.size === 0 && (
        <p className="adm-selectall">
          <label><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(rows.map((r) => r.id)))} /> Select all on this page</label>
          <span className="mdp-muted">Tick people to sign out, suspend or unsuspend several at once.</span>
        </p>
      )}
      {perms.can("users.suspend") && sel.size > 0 && (
        <div className="adm-bulkbar" role="region" aria-label="Bulk actions">
          <strong>{sel.size} selected</strong>
          {!allOn && <Button size="sm" variant="ghost" onClick={() => setSel(new Set(rows.map((r) => r.id)))}>Select all on this page</Button>}
          <Button size="sm" onClick={() => bulk("signout")}>Sign out</Button>
          <Button size="sm" onClick={() => bulk("unsuspend")}>Unsuspend</Button>
          <Button size="sm" className="ui-btn--danger" onClick={() => bulk("suspend")}>Suspend</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Clear</Button>
        </div>
      )}
      <ListBody details={false} state={list} caption="Users" empty="No users match these filters."
        cols={[...(perms.can("users.suspend") ? ["Select"] : []), "User", "Email", "Role", "Status", "Joined", "Sessions", "Actions"]}
        row={(u) => (
          <tr key={u.id} aria-selected={sel.has(u.id)}>
            {perms.can("users.suspend") && <td className="adm-check"><input type="checkbox" aria-label={`Select @${u.username}`} checked={sel.has(u.id)} onChange={() => toggle(u.id)} /></td>}
            <td><span className="adm-identity"><Monogram label={u.name || u.username} /><span><strong>{u.name}</strong><br /><span className="mdp-muted">@{u.username}</span></span></span></td>
            <td><Masked value={u.email} reveal={perms.can("users.pii") ? `console/users/${u.id}/reveal` : undefined} label={`email of @${u.username}`} /></td>
            <td><Status value={roleLabel(u)} /></td><td><Status value={u.suspended ? "SUSPENDED" : "ACTIVE"} /></td>
            <td data-sort={u.createdAt ?? ""}>{when(u.createdAt)}</td><td>{u._count?.sessions ?? 0}</td>
            <td><Button size="sm" href={`/admin/users?open=${u.id}`} aria-label={`Open @${u.username}`}>Open</Button></td>
          </tr>
        )} />
      {dialog}
    </section>
    </>
  );
}

type Staff = U & { slackLinks: number; lastAction: string | null; actions: number };
export function AdminStaff() {
  const { data, error, reload } = useAdmin<{ rows: Staff[] }>("console/staff");
  const perms = usePerms();
  return (
    <section>
      <Head title="Staff and roles" sub={`Staff tiers: Support < Moderator < Admin < Owner. Only owners grant or change staff access.${perms.tier ? ` Your role is ${TIERS.find(([t]) => t === perms.tier)?.[1].split(" (")[0] ?? perms.tier}.` : ""}`} />
      <p className="adm-note">
        {perms.can("staff.manage")
          ? <>To add staff, find the person in <Link className="adm-link" href="/admin/users">People</Link>, choose Open, then pick a staff tier under Change role. To remove access, change their role back to Subscriber.</>
          : "Only an owner can add staff or change a staff tier."}
      </p>
      <dl className="adm-tiers">
        {TIERS.map(([t, l]) => <div key={t}><dt><Status value={t} /></dt><dd>{l.replace(/^[^(]+\(|\)$/g, "")}</dd></div>)}
      </dl>
      {error ? <Failure error={error} retry={reload} /> : !data ? <Loading /> : (
        <Table details={false} caption="Staff" filterBy="Tier" head={["Staff member", "Email", "Tier", "Status", "Slack", "Admin actions", "Last action", "Actions"]}>
          {data.rows.map((s) => (
            <tr key={s.id}>
              <td><span className="adm-identity"><Monogram label={s.name || s.username} /><span><strong>{s.name}</strong><br /><span className="mdp-muted">@{s.username}</span></span></span></td>
              <td><Masked value={s.email} reveal={perms.can("users.pii") ? `console/users/${s.id}/reveal` : undefined} label={`email of @${s.username}`} /></td>
              <td><Status value={s.staffRole ?? "ADMIN"} /></td>
              <td><Status value={s.suspended ? "SUSPENDED" : "ACTIVE"} /></td><td>{s.slackLinks ? `${s.slackLinks} linked` : "—"}</td>
              <td>{s.actions}</td><td data-sort={s.lastAction ?? ""}>{when(s.lastAction)}</td><td><Button size="sm" href={`/admin/users?open=${s.id}`} aria-label={`Open @${s.username}`}>Open</Button></td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}
