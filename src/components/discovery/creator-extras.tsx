"use client";
// Creator profile extras (phase 12, sandbox only): membership tiers, tips and pay-per-view unlocks for visitors;
// tier management, post gating, earnings v2, payouts and analytics for the creator viewing their own profile.
// Mounted by the architect on creator profiles: <CreatorExtras username="..." />. Owned by the creator-admin agent.
import { Modal } from "../ui";
import { GateButton } from "@/components/auth-gate";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { EURO_PATTERN, centsToEuro, euroError, euroToCents } from "@/lib/euro-input";

type Tier = { id: string; name: string; priceCents: number; currency: string; benefits: string; position: number; active: boolean; unlocked?: boolean; _count?: { posts: number } };
type TiersResp = {
  sandboxCheckout?: boolean;
  creator: { id: string; username: string; name: string };
  isOwner: boolean;
  /** False for creators with 18+ posts (SEC-004); the server also rejects tips to them. */
  tipsAllowed?: boolean;
  paymentsOpen?: boolean;
  subscription: { status: string; priceCents: number; currentPeriodEnd: string | null; active: boolean } | null;
  tiers: Tier[];
};
type Locked = { id: string; preview: string; ppvPriceCents: number | null; tier: { id: string; name: string; priceCents: number } | null; purchaseStatus: string | null; unlocked: boolean };
const money = (c: number, cur = "EUR") => new Intl.NumberFormat("en-GB", { style: "currency", currency: cur }).format(c / 100);
const toCents = (v: string) => euroToCents(v) ?? 0;
/** Throws the validation message for a euro amount in [min, max] cents (shown by the caller). */
function checkEuro(v: string, min: number, max: number) {
  const err = euroError(v, { min, max });
  if (err) throw new Error(err);
  return toCents(v);
}
const euroProps = { type: "text", inputMode: "decimal", pattern: EURO_PATTERN, title: "Euros with at most 2 decimals, for example 4.99", placeholder: "4.99" } as const;

function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>(path)
      .then((d) => live && (setData(d), setError("")))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, reload };
}

export function CreatorExtras({ username }: { username: string }) {
  const tiers = useLoad<TiersResp>(`tiers?creator=${encodeURIComponent(username)}`);
  const [me, setMe] = useState<{ id: string } | null | undefined>(undefined);
  useEffect(() => {
    api<{ id: string } | null>("me").then(setMe).catch(() => setMe(null));
  }, []);
  if (tiers.error) return <div className="mdp-card mdp-error" role="alert">{tiers.error}</div>;
  if (!tiers.data || me === undefined) return <div role="status" className="mdp-skeleton" aria-busy="true" aria-label="Loading creator options" />;
  return (
    <div className="cx">
      {tiers.data.isOwner ? <OwnerPanel /> : <VisitorPanel t={tiers.data} signedIn={!!me} reload={tiers.reload} />}
    </div>
  );
}

function Msg({ text }: { text: string }) {
  return text ? <p role="status" className="mdp-muted">{text}</p> : null;
}

function VisitorPanel({ t, signedIn, reload }: { t: TiersResp; signedIn: boolean; reload: () => void }) {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, setPending] = useState<{ kind: "tier" | "ppv" | "tip"; id: string; label: string } | null>(null);
  const locked = useLoad<{ posts: Locked[] }>(`ppv?creator=${encodeURIComponent(t.creator.username)}`);
  const [opened, setOpened] = useState<Record<string, string>>({});
  const [tip, setTip] = useState({ amount: "5", note: "" });

  async function run<T>(key: string, fn: () => Promise<T>) {
    setBusy(key);
    setMsg("");
    try {
      return await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  const confirm = () =>
    pending &&
    run("confirm", async () => {
      if (pending.kind === "tier") await api("tiers/confirm", { transactionId: pending.id });
      if (pending.kind === "ppv") await api(`ppv/${pending.id}/confirm`, {});
      if (pending.kind === "tip") await api(`tips/${pending.id}/confirm`, {});
      setMsg(pending.kind === "tip" ? "Tip sent. Thank you!" : "Payment confirmed. You have access now.");
      setPending(null);
      reload();
      locked.reload();
    });

  return (
    <>
      {pending && (
        <Modal
          open
          title="Confirm test payment"
          onClose={() => { if (!busy) setPending(null); }}
          footer={
            <div className="mdp-actions">
              <button className="mdp-btn" disabled={!!busy} onClick={() => setPending(null)}>Not now</button>
              <button className="mdp-btn mdp-primary" disabled={!!busy} onClick={confirm}>{busy === "confirm" ? "Confirming…" : "Confirm test payment"}</button>
            </div>
          }
        >
          <p>{pending.label}. This is a test payment. No card is charged and no money moves.</p>
          <Msg text={msg} />
        </Modal>
      )}
      {!pending && <Msg text={msg} />}
      {/* Visitors only see sections with something in them. */}
      {(t.tiers.length > 0 || t.subscription?.active) && (
      <section className="mdp-card" aria-labelledby="cx-tiers">
        <div className="mdp-page-head"><h2 id="cx-tiers">Membership tiers</h2><span className="cx-sandbox">{t.paymentsOpen === false || t.sandboxCheckout === false ? "Opening soon" : "Test payments"}</span></div>
        {t.subscription?.active && <p>You are subscribed{t.sandboxCheckout ? ` at ${money(t.subscription.priceCents)}/month` : ""}. Tier changes apply after your current period ends.</p>}
        {t.tiers.length > 0 && (
          <div className="cx-tiers">
            {t.tiers.map((tier) => (
              <article key={tier.id} className={`cx-tier ${tier.unlocked ? "cx-on" : ""}`}>
                <h3>{tier.name}</h3>
                {t.sandboxCheckout && <div className="cx-price">{money(tier.priceCents, tier.currency)} <small>/ month</small></div>}
                {tier.benefits && <p className="cx-benefits">{tier.benefits}</p>}
                {tier.unlocked ? (
                  <span className="mdp-badge">Included in your subscription</span>
                ) : !t.sandboxCheckout ? <span>Purchases are unavailable during launch.</span> : !signedIn ? (
                  <GateButton action="subscribe" title={`Sign up to join ${tier.name} by ${t.creator.name}`}>Join {tier.name}</GateButton>
                ) : (
                  <button
                    className="mdp-btn mdp-primary"
                    disabled={!!busy || !!t.subscription?.active}
                    title={t.subscription?.active ? "You already have an active subscription period" : undefined}
                    onClick={() =>
                      run(tier.id, async () => {
                        const r = await api<{ transactionId: string }>(`tiers/${tier.id}/checkout`, { idempotencyKey: crypto.randomUUID() });
                        setPending({ kind: "tier", id: r.transactionId, label: `Join ${tier.name} for ${money(tier.priceCents, tier.currency)} per month` });
                      })
                    }
                  >
                    {t.subscription?.active ? "Available after your period ends" : `Join ${tier.name}`}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
      )}

      {(locked.error || !!locked.data?.posts.length) && (
      <section className="mdp-card" aria-labelledby="cx-ppv">
        <h2 id="cx-ppv">Locked posts</h2>
        {locked.error ? <p className="mdp-error">{locked.error}</p> : (
          <ul className="cx-locked">
            {locked.data?.posts.map((p) => (
              <li key={p.id}>
                <p>{p.preview || "Locked post"}<br /><small className="mdp-muted">{p.tier ? `${p.tier.name} tier` : ""}{t.sandboxCheckout && p.tier && p.ppvPriceCents ? " or " : ""}{t.sandboxCheckout && p.ppvPriceCents ? `${money(p.ppvPriceCents)} to unlock` : ""}</small></p>
                {p.unlocked ? (
                  <button className="mdp-btn" disabled={!!busy} onClick={() => run(p.id, async () => { const r = await api<{ body: string }>(`ppv/${p.id}`); setOpened({ ...opened, [p.id]: r.body }); })}>Read</button>
                ) : !t.sandboxCheckout ? <span>Purchases are unavailable during launch.</span> : !signedIn ? (
                  <GateButton action="unlock" title={`Sign up to unlock this post by ${t.creator.name}`}>Unlock</GateButton>
                ) : p.ppvPriceCents ? (
                  <button className="mdp-btn mdp-primary" disabled={!!busy} onClick={() => run(p.id, async () => {
                    const r = await api<{ purchaseId: string; status: string }>(`ppv/${p.id}/purchase`, {});
                    if (r.status === "SUCCEEDED") return locked.reload();
                    setPending({ kind: "ppv", id: r.purchaseId, label: `Unlock this post for ${money(p.ppvPriceCents!)}` });
                  })}>Unlock {money(p.ppvPriceCents)}</button>
                ) : (
                  <span className="mdp-badge">Join the {p.tier?.name} tier to read</span>
                )}
                {opened[p.id] !== undefined && <div className="cx-body">{opened[p.id]}</div>}
              </li>
            ))}
          </ul>
        )}
      </section>
      )}

      {t.sandboxCheckout && t.tipsAllowed !== false && (
      <section className="mdp-card" aria-labelledby="cx-tip-h">
        <h2 id="cx-tip-h">Send a tip</h2>
        {!signedIn ? <GateButton action="tip" title={`Sign up to tip ${t.creator.name}`} className="mdp-btn">Send a tip</GateButton> : (
          <form className="cx-tip" onSubmit={(e) => {
            e.preventDefault();
            run("tip", async () => {
              const amountCents = checkEuro(tip.amount, 100, 100_000);
              const r = await api<{ tipId: string }>("tips", { username: t.creator.username, amountCents, note: tip.note });
              setPending({ kind: "tip", id: r.tipId, label: `Tip ${t.creator.name} ${money(toCents(tip.amount))}` });
            });
          }}>
            <label>Amount (€, 1.00 to 1000.00)<input {...euroProps} required value={tip.amount} onChange={(e) => setTip({ ...tip, amount: e.target.value })} /></label>
            <label>Note (optional)<input maxLength={280} value={tip.note} onChange={(e) => setTip({ ...tip, note: e.target.value })} /></label>
            <button className="mdp-btn mdp-primary" disabled={!!busy}>Send tip</button>
          </form>
        )}
      </section>
      )}
    </>
  );
}

type OwnerData = { tiers: Tier[]; posts: { id: string; preview: string; tierId: string | null; ppvPriceCents: number | null }[] };
type Earnings = { feePercent: number; grossCents: number; feeCents: number; netCents: number; availableCents: number; minPayoutCents: number; byMonth: { month: string; subscriptionsCents: number; ppvCents: number; tipsCents: number; grossCents: number; feeCents: number; netCents: number }[]; payouts: { id: string; amountCents: number; status: string; createdAt: string }[] };
type Analytics = { newSubscribersByMonth: { month: string; count: number }[]; activeSubscribers: number; revenueBySource: { subscriptionsCents: number; ppvCents: number; tipsCents: number }; topPosts: { id: string; preview: string; reactions: number; comments: number }[] };

function OwnerPanel() {
  const own = useLoad<OwnerData>("creator/tiers");
  const earn = useLoad<Earnings>("creator/earnings-v2");
  const stats = useLoad<Analytics>("creator/analytics-v2");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", price: "5.00", benefits: "" });
  const [payout, setPayout] = useState("");
  async function act(path: string, data: unknown, done: string) {
    if (path === "__invalid") return setMsg(done);
    setBusy(true);
    setMsg("");
    try {
      await api(path, data);
      setMsg(done);
      own.reload();
      earn.reload();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const active = own.data?.tiers.filter((t) => t.active) ?? [];
  return (
    <>
      <Msg text={msg} />
      <section className="mdp-card" aria-labelledby="cx-own-tiers">
        <div className="mdp-page-head"><h2 id="cx-own-tiers">Your membership tiers</h2><span className="cx-sandbox">Test payments</span></div>
        <p className="mdp-muted">Subscribers whose monthly price is at or above a tier&apos;s price can read posts gated to that tier.</p>
        {own.error ? <p className="mdp-error">{own.error}</p> : !own.data ? (
          <div className="mdp-skeleton" aria-busy="true" />
        ) : !active.length && <p className="mdp-empty">No active tiers yet.</p>}
        <div className="cx-tiers">
          {active.map((t) => <TierEditor key={t.id} t={t} busy={busy} act={act} />)}
        </div>
        <form className="mdp-form" onSubmit={(e) => { e.preventDefault(); const err = euroError(form.price, { min: 100, max: 100_000 }); if (err) return setMsg(err); act("tiers", { name: form.name, priceCents: toCents(form.price), benefits: form.benefits, position: active.length }, "Tier created.").then(() => setForm({ name: "", price: "5.00", benefits: "" })); }}>
          <h3>New tier</h3>
          <label>Name<input required minLength={2} maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Monthly price (€, e.g. 4.99)<input {...euroProps} required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
          <label>Benefits<textarea maxLength={1000} rows={3} value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })} /></label>
          <button className="mdp-btn mdp-primary" disabled={busy || active.length >= 10}>{active.length >= 10 ? "Limit of 10 tiers reached" : "Create tier"}</button>
        </form>
      </section>

      <section className="mdp-card" aria-labelledby="cx-gate">
        <h2 id="cx-gate">Gate your posts</h2>
        {own.error ? <p className="mdp-error">{own.error}</p> : !own.data ? <div className="mdp-skeleton" aria-busy="true" /> : !own.data.posts.length ? <p className="mdp-empty">No posts yet. Create one at /creator/posts/new.</p> : (
          <ul className="cx-locked">
            {own.data.posts.map((p) => <PostGate key={p.id} p={p} tiers={active} busy={busy} act={act} />)}
          </ul>
        )}
      </section>

      <section className="mdp-card" aria-labelledby="cx-earn">
        <h2 id="cx-earn">Earnings</h2>
        {earn.error ? <p className="mdp-error">{earn.error}</p> : !earn.data ? <div className="mdp-skeleton" aria-busy="true" /> : (
          <>
            <div className="cx-stats">
              <div><span className="mdp-muted">Gross</span><strong>{money(earn.data.grossCents)}</strong></div>
              <div><span className="mdp-muted">Platform fee ({earn.data.feePercent}%)</span><strong>{money(earn.data.feeCents)}</strong></div>
              <div><span className="mdp-muted">Net</span><strong>{money(earn.data.netCents)}</strong></div>
              <div><span className="mdp-muted">Available</span><strong>{money(earn.data.availableCents)}</strong></div>
            </div>
            {!earn.data.byMonth.length ? <p className="mdp-muted">No monthly earnings yet.</p> : (
              <div className="adm-table-wrap"><table className="adm-table"><caption className="adm-sr">Earnings by month</caption>
                <thead><tr><th scope="col">Month</th><th scope="col">Subscriptions</th><th scope="col">Pay-per-view</th><th scope="col">Tips</th><th scope="col">Fee</th><th scope="col">Net</th></tr></thead>
                <tbody>{earn.data.byMonth.map((m) => <tr key={m.month}><td>{m.month}</td><td>{money(m.subscriptionsCents)}</td><td>{money(m.ppvCents)}</td><td>{money(m.tipsCents)}</td><td>{money(m.feeCents)}</td><td>{money(m.netCents)}</td></tr>)}</tbody>
              </table></div>
            )}
            <form className="cx-tip" onSubmit={(e) => { e.preventDefault(); const err = euroError(payout, { min: earn.data!.minPayoutCents, max: earn.data!.availableCents }); if (err) return setMsg(err); act("creator/earnings-v2/payout", { amountCents: toCents(payout) }, "Payout requested. An administrator will review it.").then(() => setPayout("")); }}>
              <label>Payout amount (€, at least {(earn.data.minPayoutCents / 100).toFixed(2)})<input {...euroProps} placeholder={(earn.data.minPayoutCents / 100).toFixed(2)} required value={payout} onChange={(e) => setPayout(e.target.value)} /></label>
              <button className="mdp-btn mdp-primary" disabled={busy || earn.data.availableCents < earn.data.minPayoutCents}>{earn.data.availableCents < earn.data.minPayoutCents ? `You need at least ${money(earn.data.minPayoutCents)} available` : "Request payout"}</button>
            </form>
            {!earn.data.payouts.length ? <p className="mdp-muted">No payouts yet.</p> : <ul>{earn.data.payouts.map((p) => <li key={p.id}>{money(p.amountCents)} · {p.status.replace(/_/g, " ").toLowerCase()} · {new Date(p.createdAt).toLocaleDateString("en-GB", { timeZone: "UTC" })}</li>)}</ul>}
          </>
        )}
      </section>

      <section className="mdp-card" aria-labelledby="cx-stats">
        <h2 id="cx-stats">Analytics</h2>
        {stats.error ? <p className="mdp-error">{stats.error}</p> : !stats.data ? <div className="mdp-skeleton" aria-busy="true" /> : (
          <>
            <div className="cx-stats">
              <div><span className="mdp-muted">Active subscribers</span><strong>{stats.data.activeSubscribers}</strong></div>
              <div><span className="mdp-muted">Subscriptions</span><strong>{money(stats.data.revenueBySource.subscriptionsCents)}</strong></div>
              <div><span className="mdp-muted">Pay-per-view</span><strong>{money(stats.data.revenueBySource.ppvCents)}</strong></div>
              <div><span className="mdp-muted">Tips</span><strong>{money(stats.data.revenueBySource.tipsCents)}</strong></div>
            </div>
            <h3>New subscribers by month</h3>
            {stats.data.newSubscribersByMonth.length ? <ul>{stats.data.newSubscribersByMonth.map((m) => <li key={m.month}>{m.month}: {m.count}</li>)}</ul> : <p className="mdp-muted">No subscribers in the last six months.</p>}
            <h3>Top posts by reactions</h3>
            {stats.data.topPosts.length ? <ol>{stats.data.topPosts.map((p) => <li key={p.id}>{p.preview || "Untitled post"} · {p.reactions} reactions · {p.comments} comments</li>)}</ol> : <p className="mdp-muted">No posts yet.</p>}
          </>
        )}
      </section>
    </>
  );
}

type Act = (path: string, data: unknown, done: string) => Promise<void>;
function TierEditor({ t, busy, act }: { t: Tier; busy: boolean; act: Act }) {
  const [f, setF] = useState({ name: t.name, price: centsToEuro(t.priceCents), benefits: t.benefits });
  return (
    <form className="cx-tier mdp-form" onSubmit={(e) => { e.preventDefault(); const err = euroError(f.price, { min: 100, max: 100_000 }); if (err) return act("__invalid", null, err); act(`tiers/${t.id}/update`, { name: f.name, priceCents: toCents(f.price), benefits: f.benefits }, "Tier saved."); }}>
      <label>Name<input required minLength={2} maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>Monthly price (€)<input {...euroProps} required value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
      <label>Benefits<textarea rows={2} maxLength={1000} value={f.benefits} onChange={(e) => setF({ ...f, benefits: e.target.value })} /></label>
      <small className="mdp-muted">{t._count?.posts ?? 0} gated posts</small>
      <div className="adm-actions">
        <button className="mdp-btn mdp-primary adm-sm" disabled={busy}>Save</button>
        <button type="button" className="mdp-btn adm-sm adm-danger" disabled={busy} onClick={() => act(`tiers/${t.id}/archive`, {}, "Tier archived. Gated posts keep their tier until you change them.")}>Archive</button>
      </div>
    </form>
  );
}

function PostGate({ p, tiers, busy, act }: { p: OwnerData["posts"][number]; tiers: Tier[]; busy: boolean; act: Act }) {
  const [price, setPrice] = useState(centsToEuro(p.ppvPriceCents));
  return (
    <li>
      <p>{p.preview || "Untitled post"}</p>
      <label>
        <span className="adm-sr">Tier for this post</span>
        <select value={p.tierId ?? ""} disabled={busy} onChange={(e) => act("tiers/assign", { postId: p.id, tierId: e.target.value || null }, "Post tier updated.")}>
          <option value="">No tier</option>
          {tiers.map((t) => <option key={t.id} value={t.id}>{t.name} ({money(t.priceCents)})</option>)}
        </select>
      </label>
      <form className="adm-row-form" onSubmit={(e) => { e.preventDefault(); const err = euroError(price, { min: 100, max: 100_000, required: false }); if (err) return act("__invalid", null, err); act(`ppv/${p.id}/price`, { priceCents: price.trim() ? toCents(price) : null }, price ? "Pay-per-view price set." : "Pay-per-view removed."); }}>
        <label><span className="adm-sr">Pay-per-view price in euros, e.g. 4.99 (empty for none)</span>
          <input {...euroProps} placeholder="PPV € 4.99" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <button className="mdp-btn adm-sm" disabled={busy}>Set PPV</button>
      </form>
    </li>
  );
}

export default CreatorExtras;
