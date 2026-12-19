"use client";
// Side panel of the staff console on wide screens: work that waits, recent staff actions and import health.
// Every row comes from an existing admin API; a section the role may not read is left out.
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Status, useAdmin, when } from "./kit";

/** Modules with compact tables. Wide tables keep the full width. */
export const SIDE_MODULES = new Set([
  "queue", "moderation", "blocks", "creators", "age", "dating", "events", "venues", "organizers", "categories", "comments", "outings",
  "duplicates", "jobs", "seo", "usage", "support", "incidents", "flags", "announcements", "security", "plans", "subscriptions", "purchases",
  "refunds", "revenue", "payouts",
]);

const WIDE = "(min-width: 1360px)";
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

const words = (action: string) => {
  const text = action.replace(/^admin\./, "").replace(/[._]/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function Panel({ work }: { work: Work[] }) {
  const actions = useAdmin<{ rows: { id: string; action: string; createdAt: string; actor: { username: string } | null }[] }>("console/audit?action=admin.&take=6");
  const imports = useAdmin<{ items: { id: string; source?: { name: string }; status: string; createdAt: string }[] }>("admin-sources/jobs?page=1");
  const known = work.filter((w) => w.count != null);
  return (
    <aside className="adm-side" aria-label="Summary">
      {known.length > 0 && (
        <section>
          <h2>Waiting for staff</h2>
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
      {actions.data && (
        <section>
          <h2>Recent staff actions</h2>
          {actions.data.rows.length ? (
            <ul>
              {actions.data.rows.slice(0, 6).map((a) => (
                <li key={a.id} className="adm-side__event">
                  <strong>{words(a.action)}</strong>
                  <small>
                    {a.actor ? `@${a.actor.username}` : "system"} · {when(a.createdAt)}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mdp-muted">No staff actions recorded yet.</p>
          )}
          <Link className="adm-link" href="/admin/audit">
            Open audit log
          </Link>
        </section>
      )}
      {imports.data && imports.data.items.length > 0 && (
        <section>
          <h2>Import health</h2>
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
