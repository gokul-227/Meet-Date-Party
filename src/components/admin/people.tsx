"use client";
// Users (directory, detail drawer, suspend / sign out / role / delete / entitlements) and Staff.
import { useState } from "react";
import { Button } from "@/components/ui";
import { Drawer, Failure, Head, ListBody, Loading, Search, Select, Status, Table, Toolbar, useAdmin, useConfirm, useList, when, money } from "./kit";

type U = { id: string; username: string; name: string; email: string; role: string; suspended: boolean; emailVerifiedAt: string | null; createdAt: string; _count?: { sessions: number; posts: number } };
type Detail = {
  user: U & { creator: { verification: string } | null; oauthAccounts: { provider: string }[]; _count: Record<string, number> };
  lastSession: { createdAt: string } | null;
  entitlements: { subscriptions: { id: string; status: string; priceCents: number; currency: string; currentPeriodEnd: string | null; creator: { username: string } }[]; purchases: { id: string; amountCents: number; currency: string; status: string }[]; tips: number; activeSubscribers: number };
  reportsAgainst: number;
  audits: { id: string; action: string; detail: string; createdAt: string; actor: { username: string } | null }[];
  slackLinks: number;
};

function UserDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data, error, reload } = useAdmin<Detail>(`console/users/${id}`);
  const { ask, dialog } = useConfirm(() => (reload(), onChanged()));
  const [role, setRole] = useState("");
  if (error) return <Drawer title="User" onClose={onClose}><Failure error={error} retry={reload} /></Drawer>;
  if (!data) return <Drawer title="User" onClose={onClose}><Loading /></Drawer>;
  const u = data.user;
  const base = `console/users/${u.id}`;
  return (
    <Drawer title={`@${u.username}`} onClose={onClose}>
      <dl className="adm-dl">
        <dt>Name</dt><dd>{u.name}</dd>
        <dt>Email</dt><dd>{u.email}</dd>
        <dt>Role</dt><dd><Status value={u.role} /></dd>
        <dt>Status</dt><dd><Status value={u.suspended ? "SUSPENDED" : "ACTIVE"} /></dd>
        <dt>Verified</dt><dd>{when(u.emailVerifiedAt)}</dd>
        <dt>Joined</dt><dd>{when(u.createdAt)}</dd>
        <dt>Last sign-in</dt><dd>{when(data.lastSession?.createdAt)}</dd>
        <dt>Sessions</dt><dd>{u._count.sessions}</dd>
        <dt>Sign-in methods</dt><dd>Email code{u.oauthAccounts.map((o) => `, ${o.provider}`).join("")}</dd>
        <dt>Creator</dt><dd>{u.creator?.verification ?? "—"}</dd>
        <dt>Content</dt><dd>{u._count.posts} posts · {u._count.comments} comments · {u._count.eventsCreated} events · {u._count.communitiesOwned} communities</dd>
        <dt>Reports against</dt><dd>{data.reportsAgainst}</dd>
        <dt>Slack links</dt><dd>{data.slackLinks}</dd>
      </dl>
      <h3>Actions</h3>
      <div className="adm-actions adm-wrap">
        {u.suspended
          ? <Button size="sm" onClick={() => ask({ title: `Unsuspend @${u.username}?`, path: `${base}/unsuspend` })}>Unsuspend</Button>
          : <Button size="sm" onClick={() => ask({ title: `Suspend @${u.username}?`, text: "Signs them out everywhere and blocks sign-in.", path: `${base}/suspend`, danger: true, reason: "required", label: "Suspend" })}>Suspend</Button>}
        <Button size="sm" onClick={() => ask({ title: `Sign @${u.username} out everywhere?`, path: `${base}/signout`, label: "Sign out" })}>Sign out everywhere</Button>
        <Select label="New role" value={role} onChange={(v) => { setRole(""); if (v) ask({ title: `Change role to ${v}?`, text: v === "ADMIN" ? "Grants full staff console access." : undefined, path: `${base}/role`, body: { role: v }, danger: v === "ADMIN", reason: "required", label: "Change role" }); }}
          options={[["", "Change role…"], ["SUBSCRIBER", "Subscriber"], ["CREATOR", "Creator"], ["ADMIN", "Admin"]]} />
        <Button size="sm" className="adm-danger" onClick={() => ask({ title: `Delete @${u.username} permanently?`, text: "This cannot be undone. Accounts with payments or reports cannot be deleted; suspend them instead.", path: `${base}/delete`, danger: true, reason: "required", typeToConfirm: "DELETE", label: "Delete account" })}>Delete</Button>
      </div>
      <h3>Entitlements</h3>
      <p className="mdp-muted">{data.entitlements.activeSubscribers} active subscribers · {data.entitlements.tips} tips sent · {data.entitlements.purchases.length} pay-per-view purchases</p>
      <Table caption="Subscriptions held" head={["Creator", "Status", "Price", "Renews", ""]}>
        {data.entitlements.subscriptions.length ? data.entitlements.subscriptions.map((s) => (
          <tr key={s.id}>
            <td>@{s.creator.username}</td><td><Status value={s.status} /></td><td>{money(s.priceCents, s.currency)}</td><td>{when(s.currentPeriodEnd)}</td>
            <td>{s.status === "ACTIVE" && <Button size="sm" onClick={() => ask({ title: "Revoke this subscription?", text: "Cancels access now. Refunds are issued in Billing.", path: `${base}/revoke-subscription`, body: { subscriptionId: s.id }, danger: true, label: "Revoke" })}>Revoke</Button>}</td>
          </tr>
        )) : <tr><td colSpan={5} className="mdp-muted">No subscriptions.</td></tr>}
      </Table>
      <h3>Audit trail</h3>
      <ul className="adm-timeline">
        {data.audits.length ? data.audits.map((a) => <li key={a.id}><time>{when(a.createdAt)}</time> <code>{a.action}</code> by {a.actor ? `@${a.actor.username}` : "system"} <span className="mdp-muted">{a.detail}</span></li>) : <li className="mdp-muted">No admin actions on this account.</li>}
      </ul>
      {dialog}
    </Drawer>
  );
}

export function AdminUsers() {
  const list = useList<U>("console/users");
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section>
      <Head title="User directory" sub="Search by name, username, email or id. Open a row for details and actions." />
      <Toolbar>
        <Search label="Search users" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        <Select label="Role" value={list.params.role ?? ""} onChange={(v) => list.set("role", v)} options={[["", "All roles"], ["SUBSCRIBER", "Subscribers"], ["CREATOR", "Creators"], ["ADMIN", "Admins"]]} />
        <Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "Any status"], ["active", "Active"], ["suspended", "Suspended"], ["unverified", "Unverified email"]]} />
      </Toolbar>
      <ListBody state={list} caption="Users" cols={["User", "Email", "Role", "Status", "Joined", "Sessions", ""]} empty="No users match."
        row={(u) => (
          <tr key={u.id}>
            <td><strong>{u.name}</strong><br /><span className="mdp-muted">@{u.username}</span></td>
            <td>{u.email}</td><td><Status value={u.role} /></td><td><Status value={u.suspended ? "SUSPENDED" : "ACTIVE"} /></td>
            <td>{when(u.createdAt)}</td><td>{u._count?.sessions ?? 0}</td>
            <td><Button size="sm" onClick={() => setOpen(u.id)}>View</Button></td>
          </tr>
        )} />
      {open && <UserDrawer id={open} onClose={() => setOpen(null)} onChanged={list.reload} />}
    </section>
  );
}

type Staff = U & { slackLinks: number; lastAction: string | null; actions: number };
export function AdminStaff() {
  const { data, error, reload } = useAdmin<{ rows: Staff[] }>("console/staff");
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section>
      <Head title="Staff & roles" sub="Accounts with the ADMIN role. Grant or remove it from the user directory." />
      {error ? <Failure error={error} retry={reload} /> : !data ? <Loading /> : (
        <Table caption="Staff" head={["Staff member", "Email", "Status", "Slack", "Admin actions", "Last action", ""]}>
          {data.rows.map((s) => (
            <tr key={s.id}>
              <td><strong>{s.name}</strong><br /><span className="mdp-muted">@{s.username}</span></td><td>{s.email}</td>
              <td><Status value={s.suspended ? "SUSPENDED" : "ACTIVE"} /></td><td>{s.slackLinks ? `${s.slackLinks} linked` : "—"}</td>
              <td>{s.actions}</td><td>{when(s.lastAction)}</td><td><Button size="sm" onClick={() => setOpen(s.id)}>View</Button></td>
            </tr>
          ))}
        </Table>
      )}
      {open && <UserDrawer id={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </section>
  );
}
