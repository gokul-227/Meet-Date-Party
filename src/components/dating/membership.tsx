"use client";
// /dating/plans (and /dating/checkout): which plan you are on and what that means today, then the plans side by side.
// Billing is off: nothing here takes a payment. While the server says plan limits are off, every member has what the
// paid plans include, and the page says so first.
import { TitleBand } from "@/components/title-band/title-band";
import HostLink from "next/link";
import { Check, Eye, Heart, Mail, RotateCcw, Star, Zap, type LucideIcon } from "lucide-react";
import { PLANS, PRICING_CONTACT_EMAIL, getPlan, planReference } from "@/lib/plans";
import { ListSkeleton } from "@/components/ui";
import { useLoad } from "./context";
import { Card, LoadError } from "./parts";
import "@/app/dating-membership.css";

type Subs = { plan: string; limitsOn?: boolean; history: { id: string; plan: string; catalogue_version?: number; status: string; created_at: string }[] };

/**
 * What you can do today, as large tiles. Each one mirrors a rule of the dating service: likes are not capped,
 * enhanced interest needs a paid plan and seeing who liked you needs Premium (both only while plan limits are on),
 * and a pass can be undone for 24 hours.
 */
export function Allowance({ plan, limitsOn }: { plan: string; limitsOn: boolean }) {
  const tiles: { label: string; value: string; icon: LucideIcon; tone: string }[] = [
    { label: "Likes a day", value: "No limit", icon: Heart, tone: "pink" },
    { label: "Enhanced interest", value: !limitsOn || plan !== "free" ? "Included" : "Paid plans", icon: Zap, tone: "orange" },
    { label: "See who liked you", value: !limitsOn || plan === "premium" ? "Included" : "Premium", icon: Eye, tone: "violet" },
    { label: "Undo a pass", value: "24 hours", icon: RotateCcw, tone: "blue" },
  ];
  return (
    <ul className="dmb-tiles">
      {tiles.map(({ label, value, icon: Icon, tone }) => (
        <li key={label} className={"dmb-tile dmb-tile--" + tone}>
          <Icon size={22} aria-hidden="true" />
          <b>{value}</b>
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}

export function Membership() {
  const { data, error, reload, loading } = useLoad<Subs>("/subscriptions");
  const current = data ? getPlan(data.plan) : null;
  const open = data && !data.limitsOn;
  return (
    <div className="dmb">
      <TitleBand title="Membership" tone="sunset" art="dating" />
      {error && <LoadError error={error} onRetry={reload} />}
      {loading && !data ? (
        <ListSkeleton rows={3} tone="gold" label="Loading your membership" />
      ) : (
        data &&
        current && (
          <section className="dt-card dmb-now" aria-labelledby="dmb-now-h">
            <p className="dmb-now__plan">
              <Star size={18} aria-hidden="true" /> You&apos;re on <b>{current.name}</b>
            </p>
            <h2 id="dmb-now-h">{open ? "Everything is included while we launch" : current.tagline}</h2>
            {open && <p>What the paid plans include is open to every member right now, with nothing to pay and nothing to do. We&apos;ll tell you before any charge starts.</p>}
            <Allowance plan={data.plan} limitsOn={!!data.limitsOn} />
          </section>
        )
      )}
      <Card title="The plans">
        <p className="dt-muted dmb-hint">
          Paid plans are free while we launch. Nobody is charged. <HostLink href="/pricing">Full comparison and questions</HostLink>
        </p>
        <ul className="dmb-plans">
          {PLANS.map((plan) => {
            const mine = current?.id === plan.id;
            return (
              <li key={plan.id} data-mine={mine || undefined}>
                <details>
                  <summary>
                    <span className="dmb-plans__name">
                      <b>{plan.name}</b>
                      {mine && <span className="dmb-tag">Your plan</span>}
                      {plan.recommended && !mine && <span className="dmb-tag dmb-tag--soft">Recommended</span>}
                    </span>
                    <small>{plan.tagline}</small>
                    <span className="dmb-plans__price">
                      {plan.contactOnly ? "Contact us" : plan.monthlyCents === 0 ? "Free" : open ? "Included now" : "Free during launch"}
                    </span>
                  </summary>
                  <ul className="dmb-list">
                    {plan.highlights.map((h) => (
                      <li key={h}>
                        <Check size={16} aria-hidden="true" /> {h}
                      </li>
                    ))}
                  </ul>
                  {plan.contactOnly && (
                    <a className="ui-btn ui-btn--secondary ui-btn--sm" href={`mailto:${PRICING_CONTACT_EMAIL}?subject=${encodeURIComponent("Meet-Date-Party Business plan")}`}>
                      <Mail size={16} aria-hidden="true" /> Contact us
                    </a>
                  )}
                </details>
              </li>
            );
          })}
        </ul>
      </Card>
      {data && data.history.length > 0 && (
        <Card title="Your membership history">
          <ul className="dmb-history">
            {data.history.map((s) => (
              <li key={s.id}>
                <b>{planReference(s.plan, s.catalogue_version).name}</b> · {s.status} ·{" "}
                {new Date(s.created_at).toLocaleDateString("en-GB", { timeZone: "UTC" })}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
