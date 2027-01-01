"use client";
// Side panel of the staff console on wide screens: work that waits, recent staff actions and import health.
// Every row comes from an existing admin API; a section the role may not read is left out.
import Link from "next/link";
import { canOpen } from "@/lib/admin/screens";
import { useSyncExternalStore } from "react";
import { Activity, BarChart3, CalendarDays, Compass, Database, ShieldAlert, Users } from "lucide-react";
import { CompactEmpty, Status, actionWords, usePerms, useAdmin, when } from "./kit";

/** Modules with compact tables. Wide tables keep the full width. */
export const SIDE_MODULES = new Set([
  "queue", "moderation", "blocks", "creators", "age", "dating", "events", "venues", "organizers", "categories", "comments", "outings",
  "duplicates", "jobs", "seo", "usage", "support", "incidents", "flags", "announcements", "security", "plans", "subscriptions", "purchases",
  "refunds", "revenue", "payouts",
]);

const WIDE = "(min-width: 1100px)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

type Work = { label: string; href: string; count?: number };

/** Renders (and fetches) only when there is room for it. */
export function AdminSide({ work }: { work: Work[] }) {
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);
  return wide ? <Panel work={work} /> : null;
}

const SHORTCUTS = [
  { href: "/admin/queue", label: "Review reports", Icon: ShieldAlert, accent: "red" },
  { href: "/admin/events", label: "Manage events", Icon: CalendarDays, accent: "teal" },
  { href: "/admin/users", label: "People directory", Icon: Users, accent: "green" },
  { href: "/admin/sources", label: "Data sources", Icon: Database, accent: "pink" },
  { href: "/admin/analytics", label: "Insights & analytics", Icon: BarChart3, accent: "blue" },
] as const;

type StaffAction = { id: string; action: string; createdAt: string; actor: { username: string } | null };

function Panel({ work }: { work: Work[] }) {
  const { permissions } = usePerms();
  const imports = useAdmin<{ items: { id: string; source?: { name: string }; status: string; createdAt: string }[] }>("admin-sources/jobs?page=1");
  const known = work.filter((w) => w.count != null);
  return (
    <aside className="adm-side" aria-label="Summary">
      {known.length > 0 && (
        <section className="adm-accent-red">
          <div className="adm-card-head">
            <div className="adm-card-head__title">
              <span className="adm-card-tile" aria-hidden="true"><ShieldAlert size={17} /></span>
              <h2>Waiting for staff</h2>
            </div>
          </div>
          <ul>
            {known.map((w) => (
              <li key={w.href}>
                <Link className="adm-preview" href={w.href}>
                  <span>{w.label}</span>
                  <b className={w.count ? "adm-count" : "adm-side__zero"}>{w.count}</b>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="adm-accent-blue">
        <div className="adm-card-head">
          <div className="adm-card-head__title">
            <span className="adm-card-tile" aria-hidden="true"><Compass size={17} /></span>
            <h2>Quick shortcuts</h2>
          </div>
        </div>
        <ul>
          {SHORTCUTS.filter((s) => canOpen(permissions, s.href.slice("/admin/".length))).map(({ href, label, Icon, accent }) => (
            <li key={href}>
              <Link className={`adm-shortcut adm-accent-${accent}`} href={href}>
                <span className="adm-shortcut__icon" aria-hidden="true"><Icon size={16} /></span>
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {canOpen(permissions, "audit") && <RecentActions />}
      {imports.data && imports.data.items.length > 0 && (
        <section className="adm-accent-teal">
          <div className="adm-card-head">
            <div className="adm-card-head__title">
              <span className="adm-card-tile" aria-hidden="true"><Database size={17} /></span>
              <h2>Import health</h2>
            </div>
          </div>
          <ul>
            {imports.data.items.slice(0, 4).map((j) => (
              <li key={j.id}>
                <Link className="adm-preview" href={`/admin/imports?job=${j.id}`}>
                  <span>{j.source?.name ?? when(j.createdAt)}</span>
                  <Status value={j.status} />
                </Link>
              </li>
            ))}
          </ul>
          <Link className="adm-link" href="/admin/imports">
            View import runs
          </Link>
        </section>
      )}
    </aside>
  );
}

/** Own component, so the audit log is only requested for roles that may read it. */
function RecentActions() {
  const actions = useAdmin<{ rows: StaffAction[] }>("console/audit?action=admin.&take=6");
  if (!actions.data) return null;
  return (
    <section className="adm-accent-purple">
      <div className="adm-card-head">
        <div className="adm-card-head__title">
          <span className="adm-card-tile" aria-hidden="true"><Activity size={17} /></span>
          <h2>Recent staff actions</h2>
        </div>
      </div>
      {actions.data.rows.length ? (
        <ul>
          {actions.data.rows.slice(0, 6).map((a) => (
            <li key={a.id} className="adm-side__event">
              <strong>{actionWords(a.action)}</strong>
              <small>
                {a.actor ? `@${a.actor.username}` : "system"} · {when(a.createdAt)}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <CompactEmpty>No staff actions recorded yet.</CompactEmpty>
      )}
      <Link className="adm-link" href="/admin/audit">
        Open audit log
      </Link>
    </section>
  );
}
