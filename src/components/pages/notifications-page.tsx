"use client";
import Link from "next/link";
import { useState } from "react";
import { Bell, CheckCheck, Heart, MessageCircle, Sparkles, Star, UserPlus } from "lucide-react";
import type { Act, NotificationDTO } from "@/lib/types";
import { Button, Card, EmptyState, ListSkeleton, Tabs } from "../ui";
import { timeAgo } from "./time";
import "./pages.css";

const ICONS: Record<string, { icon: typeof Bell; tone: string }> = {
  follow: { icon: UserPlus, tone: "brand" },
  like: { icon: Heart, tone: "danger" },
  comment: { icon: MessageCircle, tone: "success" },
  message: { icon: MessageCircle, tone: "success" },
  subscriber: { icon: Star, tone: "warning" },
  welcome: { icon: Sparkles, tone: "brand" },
  // Mirrored from dating (modules/dating/src/server/unified.ts mirrorToBell); links go to /dating routes.
  dating_like: { icon: Heart, tone: "danger" },
  dating_match: { icon: Heart, tone: "brand" },
  dating_message: { icon: MessageCircle, tone: "success" },
};

/** /notifications: one card with All/Unread tabs, a mark-all action and rows with a type badge and unread dot. */
export function NotificationsPage({ rows, act }: { rows?: NotificationDTO[]; act: Act }) {
  const [tab, setTab] = useState("all");
  const unread = rows?.filter((n) => !n.readAt).length ?? 0;
  const shown = (rows ?? []).filter((n) => tab === "all" || !n.readAt);
  return (
    <Card className="pg-notifs" aria-labelledby="pg-notifs-title">
      <div className="pg-notifs__head">
        <h1 id="pg-notifs-title">Notifications</h1>
        {unread > 0 && (
          <Button variant="ghost" icon={<CheckCheck size={18} />} onClick={() => act("notifications/read", {})}>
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
        ]}
      />
      {!rows ? (
        <div className="pg-pad">
          <ListSkeleton rows={5} />
        </div>
      ) : shown.length === 0 ? (
        <EmptyState icon={<Bell size={28} />} title={tab === "unread" ? "You're all caught up" : "No notifications yet"}>
          {tab === "unread"
            ? "New likes, follows and messages will show up here."
            : "When people follow you, like your posts or message you, you'll see it here."}
        </EmptyState>
      ) : (
        <ul className="pg-notifs__list">
          {shown.map((n) => {
            const kind = ICONS[n.type] ?? { icon: Bell, tone: "brand" };
            const Icon = kind.icon;
            return (
              <li key={n.id}>
                <Link
                  className={"pg-notif" + (n.readAt ? "" : " is-unread")}
                  href={n.href}
                  onClick={() => {
                    if (!n.readAt) act("notifications/read", { id: n.id });
                  }}
                >
                  <span className={"pg-notif__icon pg-tone-" + kind.tone} aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <span className="pg-notif__text">
                    {n.text}
                    <small>{timeAgo(n.createdAt)}</small>
                  </span>
                  {!n.readAt && <span className="pg-notif__dot" aria-label="Unread" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
