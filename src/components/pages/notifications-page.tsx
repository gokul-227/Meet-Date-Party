"use client";
import Link from "next/link";
import { useState } from "react";
import { Bell, CheckCheck, Heart, HeartHandshake, MessageCircle, Sparkles, Star, UserPlus } from "lucide-react";
import type { Act, NotificationDTO } from "@/lib/types";
import { Button, Card, EmptyState, ListSkeleton, Tabs } from "../ui";
import { SuggestedCommunities, SuggestedEvents } from "../suggestions";
import { timeAgo } from "./time";
import "./notifications.css";

const ICONS: Record<string, { icon: typeof Bell; tone: string }> = {
  follow: { icon: UserPlus, tone: "brand" },
  like: { icon: Heart, tone: "danger" },
  comment: { icon: MessageCircle, tone: "success" },
  message: { icon: MessageCircle, tone: "info" },
  subscriber: { icon: Star, tone: "warning" },
  welcome: { icon: Sparkles, tone: "brand" },
  // Mirrored from dating (modules/dating/src/server/unified.ts mirrorToBell); links go to /dating routes.
  // Unread dating messages from one person are already collapsed server-side into "N new messages from X".
  dating_like: { icon: Heart, tone: "dating" },
  dating_match: { icon: HeartHandshake, tone: "dating" },
  dating_message: { icon: MessageCircle, tone: "dating" },
};
const isDating = (n: NotificationDTO) => n.type.startsWith("dating_");
/** Dating items arrive as "Dating: …"; the row shows a Dating tag instead of the prefix. */
const text = (n: NotificationDTO) => (isDating(n) ? n.text.replace(/^Dating:\s*/, "") : n.text);

const DAY = 86_400_000;
function bucket(iso: string) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = new Date(iso).getTime();
  if (t >= today) return "Today";
  if (t >= today - DAY) return "Yesterday";
  if (t >= today - 6 * DAY) return "This week";
  return "Earlier";
}

/** /notifications: All / Unread / Dating filters, grouped by day, a mark-all action and rows with a type icon and unread dot. */
export function NotificationsPage({ rows, act }: { rows?: NotificationDTO[]; act: Act }) {
  const [tab, setTab] = useState("all");
  const [marking, setMarking] = useState(false);
  const unread = rows?.filter((n) => !n.readAt).length ?? 0;
  const dating = rows?.filter(isDating) ?? [];
  const shown = (rows ?? []).filter((n) => (tab === "unread" ? !n.readAt : tab === "dating" ? isDating(n) : true));
  const groups: { label: string; items: NotificationDTO[] }[] = [];
  for (const n of shown) {
    const label = bucket(n.createdAt);
    const g = groups.at(-1);
    if (g?.label === label) g.items.push(n);
    else groups.push({ label, items: [n] });
  }
  return (
    <div className="account-page-grid ntf-layout">
      <aside className="account-context">
        <section className="account-context-card account-context-card--blue"><span className="account-tile"><Bell size={20}/></span><h2>Your updates</h2><p>Replies, follows and event plans in one place.</p><strong>{rows ? unread : "—"} unread</strong></section>
        <section className="account-context-card"><h2>Quick links</h2><Link href="/events">Explore events</Link><Link href="/communities">Find communities</Link><Link href="/dating/discover">Dating</Link></section>
      </aside>
      <div className="ntf-main">
    <Card className={"ntf" + (rows && rows.length < 6 ? "" : " mdp-grow")} aria-labelledby="ntf-title">
      <div className="ntf__head">
        <div>
          <h1 id="ntf-title">Notifications</h1>
          <p className="ntf__sub" role="status">
            {!rows ? "Loading…" : unread ? `${unread} unread` : "You're all caught up"}
          </p>
        </div>
        {unread > 0 && (
          <Button
            variant="ghost"
            icon={<CheckCheck size={18} />}
            loading={marking}
            onClick={async () => {
              setMarking(true);
              await act("notifications/read", {});
              setMarking(false);
            }}
          >
            Mark all as read
          </Button>
        )}
      </div>
      <Tabs
        label="Filter notifications"
        value={tab}
        onChange={setTab}
        items={[
          { id: "all", label: "All" },
          { id: "unread", label: unread ? `Unread (${unread})` : "Unread" },
          ...(dating.length ? [{ id: "dating", label: "Dating" }] : []),
        ]}
      />
      {!rows ? (
        <div className="ntf__pad">
          <ListSkeleton rows={6} />
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<Bell size={28} />}
          title={tab === "unread" ? "You're all caught up" : tab === "dating" ? "No dating updates" : "No notifications yet"}
          action={tab === "all" ? { label: "Find events near you", href: "/events" } : undefined}
        >
          {tab === "unread"
            ? "New likes, follows and messages will show up here."
            : tab === "dating"
              ? "Likes, matches and dating messages will show up here."
              : "When people follow you, like your posts or message you, you'll see it here."}
        </EmptyState>
      ) : (
        groups.map((g) => (
          <section className="ntf__group" key={g.label} aria-labelledby={"ntf-g-" + g.label.replace(" ", "-")}>
            <h2 id={"ntf-g-" + g.label.replace(" ", "-")}>{g.label}</h2>
            <ul className="ntf__list">
              {g.items.map((n) => {
                const kind = ICONS[n.type] ?? { icon: Bell, tone: "brand" };
                const Icon = kind.icon;
                return (
                  <li key={n.id}>
                    <Link
                      className={"ntf-row" + (n.readAt ? "" : " is-unread")}
                      href={n.href}
                      onClick={() => {
                        if (!n.readAt) act("notifications/read", { id: n.id });
                      }}
                    >
                      <span className={"ntf-row__icon ntf-tone-" + kind.tone} aria-hidden="true">
                        <Icon size={20} />
                      </span>
                      <span className="ntf-row__text">
                        <span>
                          {isDating(n) && <span className="ntf-tag">Dating</span>}
                          {text(n)}
                        </span>
                        <time dateTime={n.createdAt} title={new Date(n.createdAt).toLocaleString("en-GB", { timeZone: "UTC" })}>
                          {timeAgo(n.createdAt)}
                        </time>
                      </span>
                      {!n.readAt && (
                        <span className="ntf-row__dot">
                          <span className="ntf-sr">Unread</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </Card>
    </div>
    <aside className="account-context account-context--right"><section className="account-context-card account-context-card--purple"><span className="account-tile"><Heart size={20}/></span><h2>Stay connected</h2><p>See what is happening in your communities and city.</p><Link href="/discover">Discover more</Link></section>{rows && rows.length < 6 && (
      <>
        <SuggestedEvents limit={3} />
        <SuggestedCommunities className="mdp-grow" limit={3} />
      </>
    )}</aside>
    </div>
  );
}
