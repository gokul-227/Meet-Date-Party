"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Mail, CalendarDays, UsersRound, ShieldCheck } from "lucide-react";
import {
  PLAN_LIMIT_KEYS,
  PLAN_LIMIT_LABELS,
  PLANS,
  PRICING_CONTACT_EMAIL,
  PRICING_FAQ,
  formatEur,
  formatLimit,
  type Plan,
} from "@/lib/plans";
import "./pricing.css";

function PlanPriceBlock({
  plan,
  cycle,
}: {
  plan: Plan;
  cycle: "monthly" | "yearly";
}) {
  if (plan.contactOnly) {
    return (
      <div className="prc-price">
        <strong>Contact us</strong>
        <span>Custom plan for organizers &amp; venues · Free during launch</span>
      </div>
    );
  }
  const cents = cycle === "yearly" ? plan.yearlyCents! : plan.monthlyCents!;
  const suffix = cycle === "yearly" ? "/year" : "/month";
  if (cents === 0) {
    return (
      <div className="prc-price">
        <strong>€0</strong>
        <span>Free forever</span>
      </div>
    );
  }
  return (
    <div className="prc-price">
      <strong>€0 today</strong>
      <span>
        <span className="prc-price__strike">
          {formatEur(cents)}
          {suffix}
        </span>{" "}
        · Free during launch
      </span>
    </div>
  );
}

export function PricingView({ signedIn }: { signedIn: boolean }) {
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  return (
    <div className="pricing-layout">
      <aside className="account-context"><section className="account-context-card account-context-card--blue"><span className="account-tile"><CalendarDays size={20}/></span><h2>Meet your city</h2><p>Find events, venues and people to enjoy them with.</p><Link href="/events">Explore events</Link></section><section className="account-context-card"><span className="account-tile account-tile--green"><ShieldCheck size={20}/></span><h2>Clear pricing</h2><p>Plans are free during launch. We will explain any future charge before it starts.</p></section></aside>
      <div className="prc-main">
      <header className="prc-head">
        <span className="prc-badge prc-badge--free">Free during launch</span>
        <div className="pricing-title-row"><span className="pricing-art" aria-hidden="true"><svg viewBox="0 0 120 90"><rect x="5" y="8" width="110" height="74" rx="20" fill="#dce9ff"/><circle cx="42" cy="42" r="17" fill="#0866ff"/><circle cx="79" cy="42" r="17" fill="#e4405f"/><path d="M34 68q8-18 17 0m20 0q8-18 17 0" fill="none" stroke="#31a24c" strokeWidth="7" strokeLinecap="round"/><path d="m61 31 4 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="#ffb928"/></svg></span><div><h1>Plans &amp; pricing</h1><p>Pick the tools that fit the way you meet and plan.</p></div></div>
        <p className="prc-lede">
          Paid plans are free while we launch. Nobody is charged right now, and
          we&apos;ll tell you clearly before any charge starts. All prices are
          in euros (EUR).
        </p>
        <div
          className="prc-toggle"
          role="group"
          aria-label="Billing interval"
        >
          <button
            type="button"
            aria-pressed={cycle === "monthly"}
            onClick={() => setCycle("monthly")}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={cycle === "yearly"}
            onClick={() => setCycle("yearly")}
          >
            Yearly (2 months free)
          </button>
        </div>
      </header>

      <section aria-label="Plans" className="prc-grid">
        {PLANS.map((plan) => (
          <article
            key={plan.id}
            className={`prc-card${plan.recommended ? " prc-card--rec" : ""}`}
          >
            <div className="prc-card__top">
              <h2>{plan.name}</h2>
              {plan.recommended ? (
                <span className="prc-badge prc-badge--rec">Recommended</span>
              ) : plan.launchFree ? (
                <span className="prc-badge prc-badge--free">
                  Free during launch
                </span>
              ) : null}
            </div>
            <p className="prc-card__tag">{plan.tagline}</p>
            <PlanPriceBlock plan={plan} cycle={cycle} />
            {plan.recommended && plan.launchFree ? (
              <span className="prc-badge prc-badge--free">
                Free during launch
              </span>
            ) : null}
            <ul className="prc-list">
              {plan.highlights.map((item) => (
                <li key={item}>
                  <Check size={16} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="prc-card__cta">
              {plan.contactOnly ? (
                <a
                  className="ui-btn ui-btn--secondary"
                  href={`mailto:${PRICING_CONTACT_EMAIL}?subject=${encodeURIComponent("Meet-Date-Party Business plan")}`}
                >
                  <Mail size={16} aria-hidden="true" />
                  Contact us
                </a>
              ) : (
                <Link
                  className={`ui-btn ${plan.recommended ? "ui-btn--primary" : "ui-btn--secondary"}`}
                  href={signedIn ? "/home" : "/register"}
                >
                  {signedIn ? (plan.monthlyCents === 0 ? "Go to your feed" : "Included during launch") : "Start free"}
                </Link>
              )}
            </div>
          </article>
        ))}
      </section>

      <section className="prc-section" aria-labelledby="compare-h">
        <h2 id="compare-h">Compare plans</h2>
        <div className="prc-table-wrap">
          <table className="prc-table">
            <caption>
              Standard EUR prices shown for reference ({cycle === "yearly" ? "yearly — 2 months free" : "monthly"}). Every paid plan is free during launch.
            </caption>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                {PLANS.map((plan) => (
                  <th
                    key={plan.id}
                    scope="col"
                    className={plan.recommended ? "is-rec" : undefined}
                  >
                    {plan.name}
                    <span className="prc-table__sub">
                      {plan.contactOnly
                        ? "Contact us"
                        : cycle === "yearly"
                          ? plan.yearlyCents === 0
                            ? "€0"
                            : `${formatEur(plan.yearlyCents!)}/yr`
                          : plan.monthlyCents === 0
                            ? "€0"
                            : `${formatEur(plan.monthlyCents!)}/mo`}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Launch price</th>
                {PLANS.map((plan) => (
                  <td
                    key={plan.id}
                    className={plan.recommended ? "is-rec" : undefined}
                  >
                    {plan.contactOnly ? "Free during launch" : "€0"}
                  </td>
                ))}
              </tr>
              {PLAN_LIMIT_KEYS.map((key) => (
                <tr key={key}>
                  <th scope="row">{PLAN_LIMIT_LABELS[key]}</th>
                  {PLANS.map((plan) => {
                    const val = plan.limits[key];
                    const text = formatLimit(val);
                    return (
                      <td
                        key={plan.id}
                        className={plan.recommended ? "is-rec" : undefined}
                      >
                        {val === true ? (
                          <span className="prc-table__yes" title="Included">
                            <Check size={16} aria-hidden="true" />
                            <span className="sr-only">Included</span>
                          </span>
                        ) : val === false || val === 0 ? (
                          <span className="prc-table__no" aria-label="Not included">
                            —
                          </span>
                        ) : (
                          text
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="prc-section" aria-labelledby="faq-h">
        <h2 id="faq-h">Frequently asked questions</h2>
        <div className="prc-faq">
          {PRICING_FAQ.map((item) => (
            <details key={item.q}>
              <summary>
                <span>{item.q}</span>
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>
      </div>
      <aside className="account-context"><section className="account-context-card account-context-card--pink"><span className="account-tile account-tile--pink"><UsersRound size={20}/></span><h2>For organizers</h2><p>Reach people looking for something to do in their city.</p><a href="mailto:hello@meet-date-party.com">Talk to our team</a></section><section className="account-context-card"><h2>Questions?</h2>{PRICING_FAQ.slice(0,2).map((item)=><details key={item.q}><summary>{item.q}</summary><p>{item.a}</p></details>)}</section></aside>
    </div>
  );
}
