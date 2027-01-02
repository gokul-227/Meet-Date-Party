"use client";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCheck, Settings } from "lucide-react";
import type { Act, NotificationDTO } from "@/lib/types";
import { mergeNotices, noticeLook, type NoticeArea } from "@/lib/notification-look";
import { NoticeFace } from "../notifications/notice-face";
import { EmptyState, ListSkeleton, Tabs } from "../ui";
import { TitleBand } from "../title-band/title-band";
import { timeAgo } from "./time";
import "./notifications.css";
import "./notifications-look.css";

export const isDating = (n: NotificationDTO) => n.type.startsWith("dating_");
/** Dating items arrive as "Dating: …"; the row shows a Dating tag instead of the prefix. */
export const notificationText = (n: NotificationDTO) => (isDating(n) ? n.text.replace(/^Dating:\s*/, "") : n.text);

function bucket(iso: string) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return new Date(iso).getTime() >= today ? "Today" : "Earlier";
}

const AREAS: { id: NoticeArea; label: string }[] = [
  { id: "events", label: "Events" },
  { id: "people", label: "People" },
  { id: "dating", label: "Dating" },
  { id: "creators", label: "Creators" },
];

/** The shell's bell count reloads when the window gains focus; ask for that after marking read. */
const refreshBell = () => window.dispatchEvent(new Event("focus"));
const TABS = ["all", "unread", ...AREAS.map((a) => a.id)];

/**
 * /notifications, the one list for everything including dating (/dating/notifications opens it on Dating):
 * a title band with the one action, filters by what it is about, today and earlier, one card per item, repeats merged.
 */
export function NotificationsPage({ rows, act }: { rows?: NotificationDTO[]; act: Act }) {
  const wanted = useSearchParams().get("filter") ?? "";
  const [tab, setTab] = useState(TABS.includes(wanted) ? wanted : "all");
  const [marking, setMarking] = useState(false);
  const merged = mergeNotices(rows ?? [], bucket);
  const unread = merged.filter((n) => !n.readAt).length;
  const shown = merged.filter((n) => (tab === "all" ? true : tab === "unread" ? !n.readAt : noticeLook(n.type).area === tab));
  const groups = ["Today", "Earlier"]
    .map((label) => ({ label, items: shown.filter((n) => bucket(n.createdAt) === label) }))
    .filter((g) => g.items.length);
  return (
    <section className="ntf" aria-label="Notifications">
      <TitleBand
        title="Notifications"
        tone="sunset"
        art="party"
        sub={<span role="status">{!rows ? "Loading…" : unread ? `${unread} new` : "You’re all caught up"}</span>}
        action={
          unread > 0 && (
            <button
              type="button"
              disabled={marking}
              aria-busy={marking || undefined}
              onClick={async () => {
                setMarking(true);
                await act("notifications/read", {});
                setMarking(false);
                refreshBell();
              }}
            >
              <CheckCheck size={18} aria-hidden="true" />
              Mark all read
            </button>
          )
        }
      />
      <div className="ntf-bar">
        {merged.length > 0 && (
        <Tabs
          label="Filter notifications"
          value={tab}
          onChange={setTab}
          items={[
            { id: "all", label: "All" },
            { id: "unread", label: unread ? `New (${unread})` : "New" },
            ...AREAS.filter((a) => merged.some((n) => noticeLook(n.type).area === a.id)),
          ]}
        />
        )}
        <Link className="ntf-top__settings" href="/settings#notifications" aria-label="Notification settings" title="Notification settings">
          <Settings size={20} aria-hidden="true" />
        </Link>
      </div>
      {!rows ? (
        <ListSkeleton rows={6} tone="gold" label="Loading your notifications" />
      ) : shown.length === 0 ? (
        <EmptyState
          art="bell"
          title={tab === "all" ? "Nothing here yet" : "You’re all caught up"}
          action={tab === "all" ? { label: "Find an event", href: "/events" } : undefined}
        >
          {tab === "all" ? "Join an event or say hi to someone. Their answers land here." : "New ones show up here."}
        </EmptyState>
      ) : (
        groups.map((g) => (
          <section className="ntf__group" key={g.label} aria-labelledby={"ntf-g-" + g.label.replace(" ", "-")}>
            <h2 id={"ntf-g-" + g.label.replace(" ", "-")}>{g.label}</h2>
            <ul className="ntf__list">
              {g.items.map((n) => {
                const { action } = noticeLook(n.type, n.text);
                return (
                  <li key={n.id}>
                    <Link
                      className={"ntf-row" + (n.readAt ? "" : " is-unread")}
                      href={n.href}
                      onClick={() => {
                        if (n.ids.length) void act("notifications/read", { ids: n.ids }).then(refreshBell);
                      }}
                    >
                      <NoticeFace type={n.type} image={n.image} size={56} />
                      <span className="ntf-row__text">
                        <span>
                          {!n.readAt && <span className="ntf-sr">New: </span>}
                          {isDating(n) && <span className="ntf-tag">Dating</span>}
                          {notificationText(n)}
                        </span>
                        <small>
                          <time dateTime={n.createdAt} title={new Date(n.createdAt).toLocaleString("en-GB", { timeZone: "UTC" })}>
                            {timeAgo(n.createdAt)}
                          </time>
                          {n.more > 0 && <b>+{n.more} more</b>}
                        </small>
                      </span>
                      {action && (
                        <span className="ntf-row__go">
                          {action} <ArrowRight size={18} aria-hidden="true" />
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
    </section>
  );
}
