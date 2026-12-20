"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Mail } from "lucide-react";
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
import { LaunchGiftArt, FriendsOutArt } from "@/components/artwork/scenes";
import { JoinBand } from "@/components/public/kit";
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
    <div className="prc-main">
      <header className="prc-head">
        <div className="prc-head__copy">
        <span className="prc-badge prc-badge--free">Free during launch</span>
        <h1>Plans &amp; pricing</h1>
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
        </div>
        <div className="prc-head__art">
          <LaunchGiftArt />
        </div>
      </header>

      <section className="prc-overview" aria-label="Launch pricing summary">
        <div><span className="prc-overview__icon prc-overview__green" aria-hidden="true">✓</span><span><b>Free during launch</b><small>Current price for launch plans</small></span></div>
        <div><span className="prc-overview__icon prc-overview__blue" aria-hidden="true">€</span><span><b>{PLANS.length} plans</b><small>Compare the available options</small></span></div>
        <div><span className="prc-overview__icon prc-overview__pink" aria-hidden="true"><Mail size={20} /></span><span><b>No charge now</b><small>We will notify you before billing starts</small></span></div>
      </section>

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
                  {signedIn ? (plan.monthlyCents === 0 ? "Go to your feed" : "Included during launch") : "Join free"}
                </Link>
              )}
            </div>
          </article>
        ))}
      </section>

      <section className="prc-section" aria-labelledby="compare-h">
        <h2 id="compare-h">Compare plans</h2>
        <div className="prc-table-wrap" role="group" aria-label="Plan comparison table, scrolls sideways" tabIndex={0}>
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

      <aside className="prc-help" aria-label="Plan support">
        <span className="prc-help__icon" aria-hidden="true"><Mail size={21} /></span>
        <div><h2>Need help choosing?</h2><p>Contact us about the Business plan or any question about plan limits.</p></div>
        <a className="ui-btn ui-btn--secondary" href={`mailto:${PRICING_CONTACT_EMAIL}`}>Contact the team</a>
      </aside>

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

      {!signedIn && (
        <JoinBand title="Start free today" art={<FriendsOutArt />}>
          Every paid plan is free during launch and we do not ask for card details. Join with an email code and explore
          your city.
        </JoinBand>
      )}
    </div>
  );
}
