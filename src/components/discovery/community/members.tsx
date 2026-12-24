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
}: {
  slug: string;
  canManage: boolean;
  isOwner: boolean;
  /** Signed-in viewer: everyone else gets a Report or block button. */
  meId?: string;
}) {
  const [status, setStatus] = useState("ACTIVE");
  const { data, error, loading, reload } = useApi<{
    items: { user: UserCard; headline: string; role: string; status: string }[];
  }>(
    `communities/${slug}/members${status === "ACTIVE" ? "" : `?status=${status}`}`,
  );
  const act = useAction();
  async function manage(userId: string, action: string) {
    if (await act.run(`communities/${slug}/members`, { userId, action }))
      reload();
  }
  return (
    <section className="mdp-card">
      {canManage && (
        <div className="mdp-chips" role="group" aria-label="Member list">
          {["ACTIVE", "PENDING", "BANNED"].map((s) => (
            <button
              key={s}
              type="button"
              className="mdp-chip"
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
        data.items.map((m) => (
          <div key={m.user.id} className="soc-row soc-line">
            <Avatar user={m.user} />
            <div className="soc-grow">
              <strong>{m.user.name}</strong>{" "}
              {m.role !== "MEMBER" && (
                <span className="mdp-badge">{label(m.role)}</span>
              )}
              {m.headline && <div className="mdp-muted">{m.headline}</div>}
            </div>
            {meId && m.user.id !== meId && <ReportButton targetType="USER" targetId={m.user.id} person={m.user} label="Report" onBlocked={reload} />}
            {canManage && m.role !== "OWNER" && (
              <div className="soc-row">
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
                  <>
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
                  </>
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
          </div>
        ))
      )}
    </section>
  );
}
