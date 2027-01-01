"use client";
import Link from "next/link";
// Billing: plans and prices, subscriptions, purchases, refunds (Stripe test mode, confirmed), revenue.
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { ConfirmDialog, Donut, Empty, Failure, Head, Kpi, ListBody, Loading, Monogram, Search, Select, Status, Table, Toolbar, money, useAdmin, useList, when, UserIdentity, type UserCard } from "./kit";
import { EURO_PATTERN, euroToCents } from "@/lib/euro-input";
import { PLAN_LIMIT_KEYS, PLAN_LIMIT_LABELS, PLANS, formatLimit, isPlanLimitsEnforced } from "@/lib/plans";

type Plans = { tiers: { id: string; name: string; priceCents: number; currency: string; active: boolean; creator: UserCard; _count: { posts: number } }[]; prices: { id: string; nickname: string | null; unitAmount: number | null; currency: string; interval: string; product: string }[]; stripeError: string };
export function AdminPlans() {
  const { data, error, reload } = useAdmin<Plans>("console/billing/plans");
  if (error || !data) return <section><Head title="Plans & prices"/>{error ? <Failure error={error} retry={reload} /> : <Loading />}</section>;
  const enforced = isPlanLimitsEnforced();
  return (
    <section>
      <Head title="Plans & prices" sub="Review launch plans, test prices and creator membership tiers." accent="purple" />
      <div className="adm-plan-grid">
        {PLANS.map((plan) => (
          <div className="adm-plan-card" key={plan.id}>
            <h2>
              {plan.name}
              {plan.recommended && <Status value="FEATURED" />}
            </h2>
            <div className="adm-plan-card__price">
              {plan.contactOnly ? "Contact us" : "Free during launch"}
            </div>
            <p className="adm-plan-card__sub">
              {plan.launchFree ? "Free during launch" : "Free forever"}
            </p>
          </div>
        ))}
      </div>
      <h2>Launch plan catalogue (read-only)</h2>
      <p className="mdp-muted">
        All paid plans are free during launch. Limit enforcement (<code>PLAN_LIMITS_ENFORCED</code>):{" "}
        <strong>{enforced ? "on" : "off (everyone has full access)"}</strong>.
      </p>
      <Table caption="Launch plan catalogue" head={["Plan", "Monthly (EUR)", "Yearly (EUR)", "Launch status", ...PLAN_LIMIT_KEYS.map((k) => PLAN_LIMIT_LABELS[k])]}>
        {PLANS.map((plan) => (
          <tr key={plan.id}>
            <td>
              <strong>{plan.name}</strong>
              {plan.recommended ? " (Recommended)" : ""}
            </td>
            <td>{plan.contactOnly ? "Contact us" : "Free during launch"}</td>
            <td>{plan.contactOnly ? "Contact us" : "Free during launch"}</td>
            <td>{plan.launchFree ? "Free during launch" : "Free forever"}</td>
            {PLAN_LIMIT_KEYS.map((k) => (
              <td key={k}>{formatLimit(plan.limits[k])}</td>
            ))}
          </tr>
        ))}
      </Table>
      <h2>Test prices</h2>
      {data.stripeError ? <p className="adm-note">Test prices are unavailable. Launch plans and membership tiers are still shown.</p> : (
        <Table caption="Test prices" filterBy="Interval" head={["Price", "Name", "Amount", "Interval", "Product"]}>
          {data.prices.length ? data.prices.map((p) => <tr key={p.id}><td><code>{p.id}</code></td><td>{p.nickname ?? "—"}</td><td>{p.unitAmount == null ? "—" : money(p.unitAmount, p.currency.toUpperCase())}</td><td>{p.interval}</td><td><code>{p.product}</code></td></tr>)
            : <tr><td colSpan={5} className="mdp-muted">No active prices.</td></tr>}
        </Table>
      )}
      <h2>Creator membership tiers</h2>
      <Table caption="Tiers" filterBy="State" head={["Tier", "Creator", "Price", "Posts", "State"]}>
        {data.tiers.length ? data.tiers.map((t) => <tr key={t.id}><td>{t.name}</td><td><UserIdentity user={t.creator} /></td><td>{money(t.priceCents, t.currency)}</td><td>{t._count.posts}</td><td><Status value={t.active ? "ACTIVE" : "INACTIVE"} /></td></tr>)
          : <tr><td colSpan={5} className="mdp-muted">No tiers yet.</td></tr>}
      </Table>
    </section>
  );
}

type Sub = { id: string; status: string; renew: boolean; priceCents: number; currency: string; currentPeriodEnd: string | null; createdAt: string; subscriber: UserCard; creator: UserCard };
export function AdminSubscriptionsV3() {
  const list = useList<Sub>("console/billing/subscriptions");
  const counts = (list.data?.counts ?? {}) as Record<string, number>;
  return (
    <section>
      <Head title="Subscriptions" sub="Creator subscriptions held by members." />
      <div className="adm-kpi-grid">
        <Kpi accent="green" label="Active" value={counts.ACTIVE ?? 0} tone={counts.ACTIVE ? "ok" : undefined} />
        <Kpi accent="orange" label="Pending" value={counts.PENDING ?? 0} tone={counts.PENDING ? "warn" : undefined} />
        <Kpi accent="red" label="Canceled" value={counts.CANCELED ?? 0} tone={counts.CANCELED ? "bad" : undefined} />
        <Kpi accent="purple" label="Expired" value={counts.EXPIRED ?? 0} />
      </div>
      <Toolbar>
        <Search label="Search by username" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        <Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "All"], ["ACTIVE", "Active"], ["PENDING", "Pending"], ["CANCELED", "Canceled"], ["EXPIRED", "Expired"]]} />
      </Toolbar>
      <ListBody state={list} caption="Subscriptions" cols={["Subscriber", "Creator", "Price", "Status", "Renews", "Since"]} empty="No subscriptions."
        row={(s) => <tr key={s.id}><td><UserIdentity user={s.subscriber} /></td><td><UserIdentity user={s.creator} /></td><td>{money(s.priceCents, s.currency)}</td><td><Status value={s.status} />{!s.renew && s.status === "ACTIVE" && <span className="mdp-muted"> (ends)</span>}</td><td data-sort={s.currentPeriodEnd ?? ""}>{when(s.currentPeriodEnd)}</td><td data-sort={s.createdAt ?? ""}>{when(s.createdAt)}</td></tr>} />
    </section>
  );
}

type Purchase = { id: string; amountCents: number; currency: string; status: string; provider: string; providerEventId?: string | null; createdAt: string; user: UserCard };
export function AdminPurchases() {
  const list = useList<Purchase>("console/billing/purchases", { kind: "subscription" });
  return (
    <section>
      <Head title="Purchases" sub="Payments recorded by MDP: subscription charges, pay-per-view and tips." />
      <Toolbar>
        <Select label="Kind" value={list.params.kind ?? "subscription"} onChange={(v) => list.set("kind", v)} options={[["subscription", "Subscription payments"], ["ppv", "Pay-per-view"], ["tip", "Tips"]]} />
        <Search label="Search by username" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
      </Toolbar>
      <ListBody state={list} caption="Purchases" cols={["When", "Member", "Amount", "Status", "Provider", "Reference"]} empty="No payments."
        row={(p) => <tr key={p.id}><td data-sort={p.createdAt ?? ""}>{when(p.createdAt)}</td><td><UserIdentity user={p.user} /></td><td>{money(p.amountCents, p.currency)}</td><td><Status value={p.status} /></td><td>{p.provider}</td><td><code>{p.providerEventId ?? p.id}</code></td></tr>} />
    </section>
  );
}

type Charge = { id: string; paymentIntent: string | null; amount: number; refunded: number; currency: string; status: string; created: string; description: string; email: string };
export function AdminRefunds() {
  const { data, error, reload } = useAdmin<{ rows: Charge[]; error: string }>("console/billing/charges");
  const [target, setTarget] = useState<Charge | null>(null);
  const [amount, setAmount] = useState("");
  const refundCents = euroToCents(amount);
  const [done, setDone] = useState("");
  // Two steps: choose the amount first, then confirm with a reason. The dialog is modal, so the amount field
  // must not sit behind it.
  const [confirming, setConfirming] = useState(false);
  if (error || !data) return <section><Head title="Refunds"/>{error ? <Failure error={error} retry={reload} /> : <Loading />}</section>;
  return (
    <section>
      <Head title="Refunds" sub="Test refunds require a reason and confirmation." />
      {data.error && (
        <Empty title="Test charges are unavailable" about="refunds">
          Billing is switched off, so there are no charges to refund here. Past purchases are listed in{" "}
          <Link className="adm-link" href="/admin/purchases">Purchases</Link>.
        </Empty>
      )}
      {done && <p role="status" className="adm-note">{done}</p>}
      {!data.error && <Table caption="Test charges" filterBy="Status" head={["When", "Charge", "Customer", "Amount", "Refunded", "Status", "Actions"]}>
        {data.rows.length ? data.rows.map((c) => (
          <tr key={c.id}><td data-sort={c.created ?? ""}>{when(c.created)}</td><td><code>{c.id}</code><div className="mdp-muted">{c.description}</div></td><td>{c.email ? <span className="adm-identity"><Monogram label={c.email} /><span>{c.email}</span></span> : "—"}</td>
            <td>{money(c.amount, c.currency.toUpperCase())}</td><td>{c.refunded ? money(c.refunded, c.currency.toUpperCase()) : "—"}</td><td><Status value={c.status} /></td>
            <td>{c.status === "succeeded" && c.refunded < c.amount && <Button size="sm" onClick={() => { setAmount(""); setConfirming(false); setTarget(c); }}>Refund…</Button>}</td></tr>
        )) : <tr><td colSpan={7} className="adm-empty-cell"><Empty title="No charges recorded yet" /></td></tr>}
      </Table>}
      {target && (
        <>
          <Card pad className="adm-refund-amount">
            <label className="adm-field">Partial amount, e.g. 4.99 (empty = full refund of {money(target.amount - target.refunded, target.currency.toUpperCase())})
              <input inputMode="decimal" pattern={EURO_PATTERN} placeholder="4.99" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} />
            </label>
            {Number.isNaN(refundCents) && <p role="alert" className="mdp-error">Use an amount with at most 2 decimals, for example 4.99.</p>}
            <div className="adm-row-form">
              <Button onClick={() => setTarget(null)}>Cancel</Button>
              <Button variant="primary" disabled={Number.isNaN(refundCents)} onClick={() => setConfirming(true)}>Continue</Button>
            </div>
          </Card>
          {confirming && !Number.isNaN(refundCents) && <ConfirmDialog
            spec={{ title: `Refund ${refundCents ? money(refundCents, target.currency.toUpperCase()) : "in full"} on ${target.id}?`, text: "Confirm this test refund. No funds will move.", path: "console/billing/refund", danger: true, reason: "required", label: "Issue refund",
              body: { paymentId: target.id, confirm: true, ...(refundCents ? { amountCents: refundCents } : {}) } }}
            onClose={() => setConfirming(false)}
            onDone={(r) => { const x = (r as { refund: { id: string; status: string } }).refund; setDone(`Refund ${x.id}: ${x.status}.`); setConfirming(false); setTarget(null); reload(); }}
          />}
        </>
      )}
    </section>
  );
}

type Rev = { months: { month: string; subscription: number; ppv: number; tip: number; count: number }[]; currency: string };
export function AdminRevenue() {
  const { data, error, reload } = useAdmin<Rev>("console/billing/revenue");
  if (error || !data) return <section><Head title="Revenue"/>{error ? <Failure error={error} retry={reload} /> : <Loading />}</section>;
  const max = Math.max(1, ...data.months.map((m) => m.subscription + m.ppv + m.tip));
  const total = data.months.reduce((s, m) => s + m.subscription + m.ppv + m.tip, 0);
  const subTotal = data.months.reduce((s, m) => s + m.subscription, 0);
  const ppvTotal = data.months.reduce((s, m) => s + m.ppv, 0);
  const tipTotal = data.months.reduce((s, m) => s + m.tip, 0);
  return (
    <section>
      <Head title="Revenue" sub="Successful payments recorded on this site over the last 6 months." accent="purple" />
      <div className="adm-kpi-grid">
        <Kpi accent="purple" label="6-month total" value={money(total, data.currency)} />
        <Kpi accent="blue" label="Payments" value={data.months.reduce((s, m) => s + m.count, 0)} />
        <Kpi accent="green" label="Subscriptions" value={money(subTotal, data.currency)} />
        <Kpi accent="orange" label="Tips & pay-per-view" value={money(ppvTotal + tipTotal, data.currency)} />
      </div>
      <div className="adm-two">
        <Card pad className="adm-overview-card adm-accent-blue">
          <h2>Revenue by month</h2>
          <ul className="adm-bars adm-wide">
            {data.months.length ? data.months.map((m) => {
              const t = m.subscription + m.ppv + m.tip;
              return <li key={m.month}><span className="adm-bar-label">{m.month}</span><span className="adm-bar-track"><span className="adm-bar" style={{ width: `${(t / max) * 100}%` }} /></span><span className="adm-bar-value">{money(t, data.currency)}</span></li>;
            }) : <li className="mdp-muted">No revenue recorded yet.</li>}
          </ul>
        </Card>
        <Donut
          accent="purple"
          title="Revenue mix (6 months)"
          unit={data.currency}
          items={[
            { label: "Subscriptions", value: Number((subTotal / 100).toFixed(2)), color: "var(--brand)" },
            { label: "Pay-per-view", value: Number((ppvTotal / 100).toFixed(2)), color: "var(--cat-violet-fg)" },
            { label: "Tips", value: Number((tipTotal / 100).toFixed(2)), color: "var(--cat-green-fg)" },
          ]}
        />
      </div>
      <Table caption="Revenue by month" head={["Month", "Subscriptions", "Pay-per-view", "Tips", "Payments"]}>
        {data.months.map((m) => <tr key={m.month}><td>{m.month}</td><td>{money(m.subscription, data.currency)}</td><td>{money(m.ppv, data.currency)}</td><td>{money(m.tip, data.currency)}</td><td>{m.count}</td></tr>)}
      </Table>
    </section>
  );
}
