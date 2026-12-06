"use client";
// Settings, subscriptions and creator studio pages. Data and actions come from experience.tsx (`act`).
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/ui/theme";
import {
  BadgeCheck,
  BarChart3,
  CreditCard,
  DollarSign,
  FileText,
  KeyRound,
  LayoutDashboard,
  Mail,
  MessageCircle,
  PenSquare,
  Settings,
  Sparkles,
  SunMoon,
  UserRound,
  Users,
} from "lucide-react";
import { Avatar, Button, Card, CardTitle, EmptyState, Skeleton, Tabs } from "@/components/ui";
import { SettingsForm, CreatorSettings } from "@/components/workspace-forms";
import { AccountSection } from "./account-deletion";
import type { Account, Act, DashboardDTO, SubscriptionDTO } from "@/lib/types";
import "./account.css";

const money = (cents: number) => "€" + (cents / 100).toFixed(2);
const day = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" }) : "-";
const tone = (s: string) => {
  const v = s.toUpperCase();
  if (["ACTIVE", "SUCCEEDED", "APPROVED", "PAID"].includes(v)) return "is-good";
  if (["PENDING", "PAST_DUE", "PENDING_REVIEW", "NOT_SUBMITTED"].includes(v)) return "is-warn";
  if (["CANCELED", "FAILED", "REFUNDED", "REJECTED", "EXPIRED"].includes(v)) return "is-bad";
  return "";
};
export function StatusPill({ status }: { status: string }) {
  return <span className={"acc-status-pill " + tone(status)}>{status.replaceAll("_", " ").toLowerCase()}</span>;
}

export function PageHead({
  icon,
  title,
  sub,
  actions,
  children,
}: {
  icon: ReactNode;
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card>
      <div className="acc-head">
        <span className="acc-head__icon" aria-hidden="true">
          {icon}
        </span>
        <div className="acc-head__text">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {actions && <div className="acc-head__actions">{actions}</div>}
      </div>
      {children}
    </Card>
  );
}

/** Loading placeholder for account pages (header card + two content cards). */
export function AccountSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Card>
        <div className="acc-head">
          <Skeleton width={48} height={48} circle />
          <div className="acc-head__text" style={{ display: "grid", gap: 8 }}>
            <Skeleton width="40%" height={18} />
            <Skeleton width="60%" height={11} />
          </div>
        </div>
      </Card>
      {[0, 1].map((i) => (
        <Card key={i} className="acc-card-pad" style={{ display: "grid", gap: 12 }}>
          <Skeleton width="30%" height={14} />
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton width="50%" height={12} />
        </Card>
      ))}
    </div>
  );
}

export function SettingsPage({ me, act }: { me: Account; act: Act; setError: (m: string) => void }) {
  return (
    <>
      <PageHead icon={<Settings size={24} />} title="Settings" sub={"Signed in as " + me.email} />
      <div className="acc-settings">
        <Card as="aside" className="acc-settings__nav" aria-label="Settings sections">
          <a href="#profile">
            <UserRound size={20} aria-hidden="true" /> Profile
          </a>
          <a href="#sign-in">
            <KeyRound size={20} aria-hidden="true" /> Sign-in
          </a>
          <a href="#email">
            <Mail size={20} aria-hidden="true" /> Email
          </a>
          <a href="#appearance">
            <SunMoon size={20} aria-hidden="true" /> Appearance
          </a>
          <Link href="/creator/settings">
            <Sparkles size={20} aria-hidden="true" /> Creator space
          </Link>
          <Link href="/subscriptions">
            <CreditCard size={20} aria-hidden="true" /> Subscriptions
          </Link>
          <a href="#account">
            <Settings size={20} aria-hidden="true" /> Account
          </a>
        </Card>
        <div>
          <Card className="acc-section" id="profile" aria-labelledby="acc-profile">
            <h2 id="acc-profile">Your profile</h2>
            <p className="acc-hint">How you appear to other people.</p>
            <SettingsForm me={me} act={act} />
          </Card>
          <Card className="acc-section" id="sign-in" aria-labelledby="acc-sign-in">
            <h2 id="acc-sign-in">Sign-in</h2>
            <p className="acc-hint">
              Meet-Date-Party has no passwords. You sign in with a one-time code sent to {me.email}, or with Google or
              Microsoft if you used them before. Signing in on a new device never changes your other sessions.
            </p>
          </Card>
          <Card className="acc-section" id="email" aria-labelledby="acc-email">
            <h2 id="acc-email">Email</h2>
            <p className="acc-hint">{me.email}</p>
            <div className="acc-status">
              {me.emailVerified ? (
                <>
                  <BadgeCheck size={18} aria-hidden="true" /> Your email is verified.
                </>
              ) : (
                <>
                  <Mail size={18} aria-hidden="true" /> Your email is not verified yet.
                </>
              )}
            </div>
            <div className="acc-row" style={{ marginTop: 12 }}>
              {!me.emailVerified && (
                <Button onClick={() => act("auth/resend", {})}>Resend verification email</Button>
              )}
              <Button variant="soft" href="/creator/settings" icon={<Sparkles size={18} />}>
                Become a creator
              </Button>
            </div>
          </Card>
          <Card className="acc-section" id="appearance" aria-labelledby="acc-appearance">
            <h2 id="acc-appearance">Appearance</h2>
            <p className="acc-hint">
              Choose Light or Dark, or System to follow your device. This is the same setting as Display in the account
              menu and is saved on this device.
            </p>
            <ThemeToggle />
          </Card>
          <Card className="acc-section" id="account" aria-labelledby="acc-account">
            <AccountSection />
          </Card>
        </div>
      </div>
    </>
  );
}

export function SubscriptionsPage({ rows, act }: { rows?: SubscriptionDTO[]; act: Act }) {
  return (
    <>
      <PageHead
        icon={<CreditCard size={24} />}
        title="Subscriptions"
        sub="Creators you support. Payments are processed securely by Stripe; cancel any time."
      />
      {!rows ? null : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Sparkles size={28} />}
            title="No subscriptions yet"
            action={{ label: "Discover creators", href: "/explore" }}
          >
            Subscribe to a creator to unlock their posts. Your subscriptions show up here.
          </EmptyState>
        </Card>
      ) : (
        <div className="acc-subs">
          {rows.map((s) => (
            <Card as="article" className="acc-sub" key={s.id} aria-label={s.creator.name}>
              <div className="acc-sub__cover" aria-hidden="true" />
              <div className="acc-sub__who">
                <Avatar user={s.creator} size={64} />
                <div>
                  <Link href={"/" + s.creator.username}>
                    <h2>{s.creator.name}</h2>
                  </Link>
                  <small>@{s.creator.username}</small>
                </div>
                <StatusPill status={s.status} />
              </div>
              <dl className="acc-sub__facts">
                <div>
                  <dt>Price</dt>
                  <dd>{money(s.priceCents)}/mo</dd>
                </div>
                <div>
                  <dt>{s.renew ? "Renews" : "Ends"}</dt>
                  <dd>{day(s.currentPeriodEnd)}</dd>
                </div>
              </dl>
              <div className="acc-sub__actions">
                {s.renew ? (
                  <Button onClick={() => act("subscriptions/cancel", { subscriptionId: s.id })}>Cancel renewal</Button>
                ) : (
                  <Button variant="soft" onClick={() => act("subscriptions/renew", { subscriptionId: s.id })}>
                    Enable renewal
                  </Button>
                )}
                <Button href={"/" + s.creator.username}>View profile</Button>
              </div>
              {s.transactions.length > 0 && (
                <details>
                  <summary>Payment history ({s.transactions.length})</summary>
                  <ul className="acc-list">
                    {s.transactions.map((p) => (
                      <li key={p.id}>
                        <div className="acc-list__main">
                          <span className="acc-amount">{money(p.amountCents)}</span>{" "}
                          <small>Sandbox · {day(p.createdAt)}</small>
                        </div>
                        <StatusPill status={p.status} />
                        <Button size="sm" variant="ghost" onClick={() => act("subscriptions/refund", { transactionId: p.id })}>
                          Refund
                        </Button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

const STUDIO_TABS = [
  { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
  { id: "posts", label: "Posts", icon: <FileText size={18} /> },
  { id: "posts/new", label: "New post", icon: <PenSquare size={18} /> },
  { id: "subscribers", label: "Subscribers", icon: <Users size={18} /> },
  { id: "earnings", label: "Earnings", icon: <DollarSign size={18} /> },
  { id: "analytics", label: "Analytics", icon: <BarChart3 size={18} /> },
  { id: "messages", label: "Messages", icon: <MessageCircle size={18} /> },
  { id: "settings", label: "Settings", icon: <Settings size={18} /> },
];

/** Creator studio header with route tabs. Rendered on every /creator/* page. */
export function StudioHead({ route }: { route: string }) {
  const current = route.replace(/^\/creator\/?/, "") || "dashboard";
  const tab = STUDIO_TABS.find((t) => t.id === current);
  return (
    <PageHead
      icon={<Sparkles size={24} />}
      title={route === "/creator/settings" ? "Your creator space" : "Creator studio"}
      sub={tab && tab.id !== "dashboard" ? tab.label : "Manage your posts, subscribers and earnings."}
      actions={
        current !== "posts/new" && (
          <Button variant="primary" href="/creator/posts/new" icon={<PenSquare size={18} />}>
            Create post
          </Button>
        )
      }
    >
      <Tabs
        label="Creator studio"
        value={current}
        items={STUDIO_TABS.map((t) => ({ ...t, href: "/creator/" + t.id }))}
      />
    </PageHead>
  );
}

export function StudioDashboard({ route, dashboard }: { route: string; dashboard: DashboardDTO }) {
  const page = route.replace(/^\/creator\/?/, "") || "dashboard";
  const showSubs = ["dashboard", "subscribers"].includes(page);
  const showPay = ["dashboard", "earnings"].includes(page);
  if (["posts", "posts/new", "messages", "settings"].includes(page)) return null;
  return (
    <>
      <div className="acc-stats">
        {(
          [
            ["Sandbox earnings", money(dashboard.revenueCents), <DollarSign key="d" size={22} />],
            ["Active subscribers", dashboard.subscriberCount, <Users key="u" size={22} />],
            ["Posts", dashboard.postCount, <FileText key="f" size={22} />],
          ] as const
        ).map(([label, value, icon]) => (
          <Card className="acc-stat" key={label}>
            <span className="acc-stat__icon" aria-hidden="true">
              {icon}
            </span>
            <div>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          </Card>
        ))}
      </div>
      {page === "analytics" && (
        <Card className="acc-card-pad">
          <CardTitle>Audience overview</CardTitle>
          <p>
            {dashboard.subscriberCount} active subscribers across {dashboard.postCount} published and draft posts.
          </p>
          <p className="acc-hint">
            Current subscription value: {money(dashboard.monthly)} per period. All figures reflect sandbox database
            records.
          </p>
        </Card>
      )}
      <div className={showSubs && showPay ? "acc-split" : undefined}>
        {showSubs && (
          <Card>
            <div className="acc-card-pad" style={{ paddingBottom: 4 }}>
              <CardTitle>Subscribers</CardTitle>
            </div>
            {dashboard.subscriptions.length === 0 ? (
              <EmptyState icon={<Users size={28} />} title="No subscribers yet">
                Share your profile to grow your circle.
              </EmptyState>
            ) : (
              <ul className="acc-list">
                {dashboard.subscriptions.map((s) => (
                  <li key={s.id}>
                    <Avatar user={s.subscriber} size={40} />
                    <div className="acc-list__main">
                      <b>{s.subscriber.name}</b>
                      <small>Since {day(s.createdAt)}</small>
                    </div>
                    <StatusPill status={s.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        {showPay && (
          <Card>
            <div className="acc-card-pad" style={{ paddingBottom: 4 }}>
              <CardTitle>Payments</CardTitle>
            </div>
            {dashboard.payments.length === 0 ? (
              <EmptyState icon={<DollarSign size={28} />} title="No payments yet">
                Sandbox payments from subscribers appear here.
              </EmptyState>
            ) : (
              <ul className="acc-list">
                {dashboard.payments.map((p) => (
                  <li key={p.id}>
                    <span className="acc-stat__icon" aria-hidden="true" style={{ width: 40, height: 40 }}>
                      <DollarSign size={18} />
                    </span>
                    <div className="acc-list__main">
                      <b className="acc-amount">{money(p.amountCents)}</b>
                      <small>Sandbox · {day(p.createdAt)}</small>
                    </div>
                    <StatusPill status={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

export function StudioSettings({ dashboard, act }: { dashboard?: DashboardDTO; act: Act }) {
  return (
    <Card className="acc-section" aria-labelledby="acc-creator">
      <h2 id="acc-creator">Creator profile</h2>
      <p className="acc-hint">Your bio, category, price and cover image.</p>
      <CreatorSettings profile={dashboard?.profile ?? {}} act={act} />
      <div className="acc-row" style={{ marginTop: 16 }}>
        <Button variant="soft" icon={<BadgeCheck size={18} />} onClick={() => act("creator/verification", {})}>
          Request verification
        </Button>
      </div>
    </Card>
  );
}
