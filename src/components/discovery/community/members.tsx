"use client";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { ErrorBox, Skeleton, type UserCard, label, useAction, useApi } from "../soc-ui";
import { ReportButton } from "@/components/safety/report-or-block";

export function Members({
  slug,
  canManage,
  isOwner,
  meId,
  start = "ACTIVE",
  onChange,
}: {
  /** Someone was let in, removed or banned: the page updates its counts. */
  onChange?: () => void;
  /** Which list opens first: admins arrive here from "wants to join". */
  start?: string;
  slug: string;
  canManage: boolean;
  isOwner: boolean;
  /** Signed-in viewer: everyone else gets a Report or block button. */
  meId?: string;
}) {
  const [status, setStatus] = useState(start);
  const { data, error, loading, reload } = useApi<{
    items: { user: UserCard; headline: string; role: string; status: string }[];
  }>(
    `communities/${slug}/members${status === "ACTIVE" ? "" : `?status=${status}`}`,
  );
  const act = useAction();
  async function manage(userId: string, action: string) {
    if (await act.run(`communities/${slug}/members`, { userId, action })) {
      reload();
      onChange?.();
    }
  }
  return (
    <section className="mdp-card">
      {canManage && (
        <div className="evj-row" role="group" aria-label="Member list">
          {["ACTIVE", "PENDING", "BANNED"].map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
            >
              {s === "ACTIVE"
                ? "Members"
                : s === "PENDING"
                  ? "Requests"
                  : "Banned"}
            </button>
          ))}
        </div>
      )}
      <ErrorBox error={act.error} />
      {loading ? (
        <Skeleton rows={2} />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <p className="mdp-muted">Nobody here.</p>
      ) : (
        <ul className={status === "ACTIVE" ? "goj-crew" : "mng-guests"}>
          {data.items.map((m) => (
            <li key={m.user.id}>
              <Avatar user={m.user} large />
              <span>
                <b>{m.user.name}</b>
                {(m.role !== "MEMBER" || m.headline) && <small>{m.role !== "MEMBER" ? label(m.role) : m.headline}</small>}
              </span>
            {canManage && m.role !== "OWNER" && (
              <div className="cmy-manage">
                {m.status === "PENDING" && (
                  <>
                    <button
                      className="mdp-btn mdp-primary"
                      disabled={act.busy}
                      onClick={() => manage(m.user.id, "approve")}
                    >
                      Approve
                    </button>
                    <button
                      className="mdp-btn"
                      disabled={act.busy}
                      onClick={() => manage(m.user.id, "reject")}
                    >
                      Reject
                    </button>
                  </>
                )}
                {m.status === "ACTIVE" && (
                  <details className="cmy-more">
                    <summary aria-label={`Manage ${m.user.name}`}>Manage</summary>
                    {isOwner && (
                      <button
                        className="mdp-btn"
                        disabled={act.busy}
                        onClick={() =>
                          manage(
                            m.user.id,
                            m.role === "ADMIN" ? "demote" : "promote",
                          )
                        }
                      >
                        {m.role === "ADMIN" ? "Remove admin" : "Make admin"}
                      </button>
                    )}
                    <button
                      className="mdp-btn"
                      disabled={act.busy}
                      onClick={() => manage(m.user.id, "remove")}
                    >
                      Remove
                    </button>
                    <button
                      className="mdp-btn soc-danger"
                      disabled={act.busy}
                      onClick={() => manage(m.user.id, "ban")}
                    >
                      Ban
                    </button>
                  </details>
                )}
                {m.status === "BANNED" && (
                  <button
                    className="mdp-btn"
                    disabled={act.busy}
                    onClick={() => manage(m.user.id, "unban")}
                  >
                    Unban
                  </button>
                )}
              </div>
            )}
              {meId && m.user.id !== meId && <ReportButton targetType="USER" targetId={m.user.id} person={m.user} label="Report" onBlocked={reload} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
