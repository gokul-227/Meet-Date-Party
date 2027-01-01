"use client";
// Settings, subscriptions and creator studio pages. Data and actions come from experience.tsx (`act`).
import { HeadArt, type HeadArtName } from "@/components/artwork/head-art";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  BadgeCheck,
  BarChart3,
  Bookmark,
  CreditCard,
  DollarSign,
  FileText,
  Heart,
  LayoutDashboard,
  MessageCircle,
  PenSquare,
  Repeat,
  Settings,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { Avatar, Button, Card, CardTitle, EmptyState, Skeleton } from "@/components/ui";
import { SuggestedCreators } from "@/components/suggestions";
import { creatorCoverPath, wideCover } from "@/lib/media/covers";
import { CreatorSettings } from "@/components/workspace-forms";
export { SettingsPage } from "./settings";
import type { Act, DashboardDTO, SubscriptionDTO } from "@/lib/types";
import "./account.css";

const money = (cents: number) => "€" + (cents / 100).toFixed(2);
const day = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "-";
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
  art = "party",
}: {
  /** null: a compact head for tool screens, no picture. */
  art?: HeadArtName | null;
  icon: ReactNode;
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card>
      <header className="acc-head">
        <div className="acc-head__title">
          <span className="acc-head__icon" aria-hidden="true">
            {icon}
          </span>
          <div className="acc-head__text">
            <h1>{title}</h1>
            {sub && <p>{sub}</p>}
          </div>
        </div>
        {actions && <div className="acc-head__actions">{actions}</div>}
        {art && <HeadArt name={art} priority />}
      </header>
      {children}
    </Card>
  );
}

/** Loading placeholder for account pages (header card + two content cards). */
export function AccountSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading">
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

export function SubscriptionsPage({ rows, act }: { rows?: SubscriptionDTO[]; act: Act }) {
  return (
    <div className="mdp-fill">
      <PageHead
        icon={<CreditCard size={24} />}
        art={null}
        title="Subscriptions"
        sub="Creators you support. You can cancel any time."
      />
      {!rows ? null : rows.length === 0 ? (
        <Card>
          <EmptyState
            art="heart"
            title="No subscriptions yet"
            action={{ label: "Find creators", href: "/explore" }}
          >
            A creator you subscribe to shows here with its renewal date. Following is free and puts their public posts on Home.
          </EmptyState>
        </Card>
      ) : (
        <div className="acc-subs">
          {rows.map((s) => (
            <Card as="article" className="acc-sub" key={s.id} aria-label={s.creator.name}>
              {/* Covers come from an authenticated no-store route, so next/image caching does not apply. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="acc-sub__cover" alt="" src={s.creator.coverId ? "/api/media/" + s.creator.coverId : wideCover(creatorCoverPath(s.creator))} />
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
                  <dd>{s.priceCents ? `${money(s.priceCents)}/mo` : "Free"}</dd>
                </div>
                <div>
                  <dt>{s.renew ? "Renews" : "Ends"}</dt>
                  <dd>{day(s.currentPeriodEnd)}</dd>
                </div>
              </dl>
              <div className="acc-sub__actions">
                {s.renew ? (
                  <Button onClick={() => act("subscriptions/cancel", { subscriptionId: s.id })}>Cancel renewal</Button>
                ) : s.sandboxCheckout && s.entitled && (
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
                          <span className="acc-amount">{p.amountCents ? money(p.amountCents) : "Free"}</span>{" "}
                          <small>{p.amountCents ? "Test payment · " : ""}{day(p.createdAt)}</small>
                        </div>
                        <StatusPill status={p.status} />
                        {s.sandboxCheckout && p.status === "SUCCEEDED" && p.amountCents > 0 && (
                          <Button size="sm" variant="ghost" onClick={() => act("subscriptions/refund", { transactionId: p.id })}>
                            Refund
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>
          ))}
        </div>
      )}
      {rows && rows.length < 3 && <SuggestedCreators exclude={rows.map((s) => s.creator.username)} />}
    </div>
  );
}

/** Title of each studio page. The menu itself is the section menu of the app shell (shell-modules.tsx). */
const STUDIO_PAGES: Record<string, [title: string, sub: string, icon: ReactNode]> = {
  dashboard: ["Dashboard", "Your posts, subscribers and earnings at a glance.", <LayoutDashboard key="i" size={24} />],
  posts: ["Your posts", "Everything you have published, newest first.", <FileText key="i" size={24} />],
  "posts/new": ["New post", "Share something with everyone here.", <PenSquare key="i" size={24} />],
  subscribers: ["Subscribers", "People who support you every month.", <Users key="i" size={24} />],
  earnings: ["Earnings", "Payments from your subscribers.", <DollarSign key="i" size={24} />],
  analytics: ["Analytics", "How people respond to your posts.", <BarChart3 key="i" size={24} />],
  settings: ["Creator profile", "Your bio, category, price and cover image.", <Settings key="i" size={24} />],
};

/** Header of every /creator/* page. Messages has its own title inside the inbox. */
export function StudioHead({ route, creator = true }: { route: string; creator?: boolean }) {
  const current = route.replace(/^\/creator\/?/, "") || "dashboard";
  if (current === "messages" || current === "posts/new") return null; // These pages carry their own title.
  if (!creator && !current.startsWith("posts"))
    return <PageHead icon={<Sparkles size={24} />} title="Become a creator" sub="Your own public page, with followers and subscribers. You do not need it to post." />;
  const [title, sub, icon] = STUDIO_PAGES[current] ?? STUDIO_PAGES.dashboard;
  return (
    <PageHead
      icon={icon}
      title={title}
      sub={sub}
      actions={
        current !== "posts/new" && (
          <Button variant="primary" href="/creator/posts/new" icon={<PenSquare size={18} />}>
            Create post
          </Button>
        )
      }
    />
  );
}

export function StudioDashboard({ route, dashboard }: { route: string; dashboard: DashboardDTO }) {
  const page = route.replace(/^\/creator\/?/, "") || "dashboard";
  const showSubs = ["dashboard", "subscribers"].includes(page);
  const showPay = ["dashboard", "earnings"].includes(page);
  if (["posts", "posts/new", "messages", "settings"].includes(page)) return null;
  const stat = {
    earned: ["Earned (test payments)", money(dashboard.revenueCents), <DollarSign key="d" size={22} />],
    monthly: ["Per month now", money(dashboard.monthly), <Repeat key="m" size={22} />],
    subscribers: ["Active subscribers", dashboard.subscriberCount, <Users key="u" size={22} />],
    followers: ["Followers", dashboard.followerCount, <UserPlus key="f" size={22} />],
    posts: ["Posts", dashboard.postCount, <FileText key="p" size={22} />],
    likes: ["Likes", dashboard.likeCount, <Heart key="l" size={22} />],
    comments: ["Comments", dashboard.commentCount, <MessageCircle key="c" size={22} />],
  } as const;
  const shown: (keyof typeof stat)[] =
    page === "analytics" ? ["followers", "likes", "comments", "posts"]
    : page === "earnings" ? ["earned", "monthly", "subscribers"]
    : page === "subscribers" ? ["subscribers", "followers", "monthly"]
    : ["followers", "subscribers", "earned", "posts"];
  return (
    <>
      <div className="acc-stats">
        {shown.map((k) => stat[k]).map(([label, value, icon]) => (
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
      {["analytics", "dashboard"].includes(page) && (
        <Card className="acc-card-pad">
          <CardTitle>{page === "analytics" ? "Posts by likes" : "Your most liked posts"}</CardTitle>
          {dashboard.topPosts.length === 0 ? (
            <EmptyState art="post" title="No posts yet" action={{ label: "Create post", href: "/creator/posts/new" }}>
              Likes, comments and saves for each post show up here.
            </EmptyState>
          ) : (
            <ol className="acc-top">
              {dashboard.topPosts.slice(0, page === "analytics" ? 10 : 3).map((p) => (
                <li key={p.id}>
                  <span className="acc-top__text">
                    <b>{p.text || "Photo or video"}</b>
                    <small>{day(p.createdAt)}</small>
                  </span>
                  <span className="acc-top__n"><Heart size={16} aria-hidden="true" /> {p.likes}<span className="sr-only"> likes</span></span>
                  <span className="acc-top__n"><MessageCircle size={16} aria-hidden="true" /> {p.comments}<span className="sr-only"> comments</span></span>
                  <span className="acc-top__n"><Bookmark size={16} aria-hidden="true" /> {p.saves}<span className="sr-only"> saves</span></span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      )}
      <div className={showSubs && showPay ? "acc-split" : undefined}>
        {showSubs && (
          <Card>
            <div className="acc-card-pad" style={{ paddingBottom: 4 }}>
              <CardTitle>Subscribers</CardTitle>
            </div>
            {dashboard.subscriptions.length === 0 ? (
              <EmptyState art="people" title="No subscribers yet">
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
              <EmptyState art="money" title="No payments yet">
                Payments from subscribers appear here. During launch they are test payments and no money moves.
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
                      <small>Test payment · {day(p.createdAt)}</small>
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
      <h2 id="acc-creator">Page details</h2>
      <CreatorSettings profile={dashboard?.profile ?? {}} act={act} />
      {/* Only while there is something to ask for: not before the page exists, nor once it is approved or waiting. */}
      {dashboard?.profile && ["NOT_SUBMITTED", "REJECTED"].includes(dashboard.profile.verification) && (
        <div className="acc-row" style={{ marginTop: 16 }}>
          <Button variant="soft" icon={<BadgeCheck size={18} />} onClick={() => act("creator/verification", {})}>
            Request verification
          </Button>
        </div>
      )}
    </Card>
  );
}
