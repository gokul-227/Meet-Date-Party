"use client";
/* Authenticated no-store media must bypass image optimization caches. */
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import type {
  Message,
  Conversation,
  Page,
  Post,
  Account,
  Attachment,
  CreatorProfile,
  Administration,
  ActionResult,
  Act,
} from "@/lib/types";
import { api as request } from "@/lib/client";
import "./account/account.css";
const api = <T = ActionResult,>(path: string, data?: unknown) =>
  request<T>(path, data);
export function Messages({ rows, act }: { rows: Conversation[]; act: Act }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const id = params.get("conversation") ?? "";
  const [messages, setMessages] = useState<Message[]>([]),
    [body, setBody] = useState(""),
    [attachment, setAttachment] = useState<string | undefined>(),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [cursor, setCursor] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    const update = () =>
      api<Page<Message>>("conversations/" + id)
        .then((v) => {
          if (live) {
            setMessages(v.items);
            setCursor(v.nextCursor);
            api("conversations/" + id + "/read", {}).catch(() => {});
          }
        })
        .catch((e) => setError(e.message));
    update();
    const t = setInterval(update, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [id]);
  return (
    <section className="panel">
      <label>
        Search conversations
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="chips">
        {rows
          .filter((c) =>
            c.other?.name.toLowerCase().includes(query.toLowerCase()),
          )
          .map((c) => (
            <button
              key={c.id}
              onClick={() => {
                router.replace(
                  pathname + "?conversation=" + encodeURIComponent(c.id),
                );
                act("conversations/" + c.id + "/read", {});
              }}
            >
              {c.other?.name} {c.unread > 0 ? "●" : ""}
            </button>
          ))}
      </div>
      {cursor && (
        <button
          onClick={async () => {
            const older = await api<Page<Message>>(
              "conversations/" + id + "?cursor=" + cursor,
            );
            setMessages((m) => [...older.items, ...m]);
            setCursor(older.nextCursor);
          }}
        >
          Earlier messages
        </button>
      )}
      {messages.map((m) => (
        <div className="bubble" key={m.id}>
          <b>{m.sender.name}</b>
          <p>{m.body}</p>
          {m.media &&
            (m.media.mime.startsWith("video") ? (
              <video controls src={"/api/media/" + m.media.id} />
            ) : (
              <img alt="Message attachment" src={"/api/media/" + m.media.id} />
            ))}
          <small>{new Date(m.createdAt).toLocaleString()}</small>
        </div>
      ))}
      {id && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPending(true);
            try {
              await api("conversations/" + id + "/messages", {
                body,
                mediaId: attachment,
              });
              setBody("");
              setAttachment(undefined);
              setMessages(
                (await api<Page<Message>>("conversations/" + id)).items,
              );
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setPending(false);
            }
          }}
        >
          <label>
            Message
            <input
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={4000}
            />
          </label>
          <label>
            Attach media
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              onChange={async (e) => {
                try {
                  if (e.target.files?.[0])
                    setAttachment(await upload(e.target.files[0], "message"));
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            />
          </label>
          {attachment && (
            <p>
              Attachment ready{" "}
              <button type="button" onClick={() => setAttachment(undefined)}>
                Remove
              </button>
            </p>
          )}
          <button
            className="primary"
            disabled={pending || (!body.trim() && !attachment)}
          >
            {pending ? "Sending…" : "Send message"}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {!id && <p>Select a conversation to start connecting.</p>}
    </section>
  );
}
export function Composer({ act, initial }: { act: Act; initial?: Post }) {
  const [media, setMedia] = useState<string[]>(
      initial?.media?.map((m: Attachment) => m.id) ?? [],
    ),
    [error, setError] = useState("");
  return (
    <section className="ui-card acc-section" aria-labelledby="acc-composer">
      <h2 id="acc-composer">{initial ? "Edit post" : "Create post"}</h2>
      <p className="acc-hint">Share something special with your followers and subscribers.</p>
      <form
        className="acc-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          await act("posts", {
            id: initial?.id,
            body: f.get("body"),
            preview: f.get("preview"),
            visibility: f.get("visibility"),
            published: f.get("published") === "on",
            mediaIds: media,
            consent: f.get("consent") === "on",
            explicit: f.get("explicit") === "on",
          });
        }}
      >
        <label className="acc-field">
          Post
          <textarea
            name="body"
            required
            maxLength={10000}
            placeholder="What do you want to share?"
            defaultValue={initial?.body ?? ""}
          />
        </label>
        <div className="acc-grid-2">
          <label className="acc-field">
            <span>
              Public preview <small>Shown to everyone, up to 280 characters.</small>
            </span>
            <input
              name="preview"
              required
              maxLength={280}
              defaultValue={initial?.preview ?? ""}
            />
          </label>
          <label className="acc-field">
            <span>
              Visibility <small>Who can read the full post.</small>
            </span>
            <select
              name="visibility"
              defaultValue={initial?.visibility ?? "PUBLIC"}
            >
              <option value="PUBLIC">Public</option>
              <option value="SUBSCRIBERS">Subscribers only</option>
            </select>
          </label>
        </div>
        <label className="acc-field acc-dropzone">
          <span>
            Photos and videos <small>JPEG, PNG, WebP, MP4 or WebM.</small>
          </span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            onChange={async (e) => {
              try {
                for (const file of Array.from(e.target.files ?? [])) {
                  const f = new FormData();
                  f.set("file", file);
                  f.set("purpose", "post");
                  const r = await fetch("/api/uploads", {
                    method: "POST",
                    body: f,
                  });
                  const data = await r.json();
                  if (!r.ok) throw Error(data.error);
                  setMedia((m) => [...m, data.id]);
                }
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          />
        </label>
        {media.length > 0 && (
          <div className="acc-attachments" aria-live="polite">
            <small>{media.length} attachments uploaded</small>
            {media.map((m) => (
              <button
                type="button"
                className="ui-btn ui-btn--secondary ui-btn--sm"
                key={m}
                onClick={() => setMedia((v) => v.filter((id) => id !== m))}
              >
                Remove attachment {media.indexOf(m) + 1}
              </button>
            ))}
          </div>
        )}
        <div className="acc-toggles">
          <label className="acc-check">
            <input
              type="checkbox"
              name="published"
              defaultChecked={initial?.published ?? true}
            />
            <span>
              Publish immediately <small>Uncheck to save a draft.</small>
            </span>
          </label>
          <label className="acc-check">
            <input
              type="checkbox"
              name="explicit"
              defaultChecked={initial?.explicit ?? false}
            />
            <span>
              Mark as 18+ (explicit)
              <small>
                18+ posts are free: they cannot be subscribers-only, pay-per-view, tier-gated or tipped, and
                viewers must sign in and confirm they are 18+.
              </small>
            </span>
          </label>
          <label className="acc-check">
            <input type="checkbox" name="consent" required />
            <span>I own this content and have consent from everyone depicted.</span>
          </label>
        </div>
        {error && <p role="alert" className="acc-error">{error}</p>}
        <div className="acc-row">
          <button type="submit" className="ui-btn ui-btn--primary ui-btn--lg">Save post</button>
        </div>
      </form>
    </section>
  );
}

async function upload(file: File, purpose: string) {
  const f = new FormData();
  f.set("file", file);
  f.set("purpose", purpose);
  const r = await fetch("/api/uploads", { method: "POST", body: f });
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data.id as string;
}
export function SettingsForm({ me, act }: { me: Account; act: Act }) {
  const [avatar, setAvatar] = useState<string | null>(me.avatarId),
    [error, setError] = useState("");
  return (
    <form
      className="acc-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        await act("settings", {
          name: f.get("name"),
          username: f.get("username"),
          avatarId: avatar,
          emailNotifications: f.get("emailNotifications") === "on",
          allowMessages: f.get("allowMessages") === "on",
          privateProfile: f.get("privateProfile") === "on",
        });
      }}
    >
      <div className="acc-avatar-row">
        {avatar ? (
          <img
            className="acc-avatar-preview"
            alt="Avatar preview"
            src={"/api/media/" + avatar}
          />
        ) : (
          <span className="acc-avatar-preview acc-avatar-empty" aria-hidden="true">
            {me.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <label className="acc-field">
          Profile picture
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              try {
                if (e.target.files?.[0])
                  setAvatar(await upload(e.target.files[0], "avatar"));
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          />
        </label>
        {avatar && (
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => setAvatar(null)}>
            Remove avatar
          </button>
        )}
      </div>
      <div className="acc-grid-2">
        <label className="acc-field">
          Display name
          <input name="name" defaultValue={me.name} required autoComplete="name" />
        </label>
        <label className="acc-field">
          Username
          <input name="username" defaultValue={me.username} required autoComplete="username" />
        </label>
      </div>
      <div className="acc-toggles">
        {["emailNotifications", "allowMessages", "privateProfile"].map((n) => (
          <label className="acc-check" key={n}>
            <input
              type="checkbox"
              name={n}
              defaultChecked={
                me.settings?.[n as keyof NonNullable<Account["settings"]>] ??
                n !== "privateProfile"
              }
            />
            <span>
              {n === "emailNotifications"
                ? "Email notifications"
                : n === "allowMessages"
                  ? "Allow direct messages"
                  : "Private profile"}
              <small>
                {n === "emailNotifications"
                  ? "Get emails about messages and activity."
                  : n === "allowMessages"
                    ? "Let people start a conversation with you."
                    : "Only approved people see your profile."}
              </small>
            </span>
          </label>
        ))}
      </div>
      {error && <p role="alert" className="acc-error">{error}</p>}
      <div className="acc-row">
        <button type="submit" className="ui-btn ui-btn--primary">Save settings</button>
      </div>
    </form>
  );
}

export function CreatorSettings({
  profile,
  act,
}: {
  profile: Partial<CreatorProfile>;
  act: Act;
}) {
  const [cover, setCover] = useState<string | null>(profile.coverId ?? null),
    [error, setError] = useState("");
  return (
    <form
      className="acc-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        await act("creator/profile", {
          bio: f.get("bio"),
          category: f.get("category"),
          location: f.get("location"),
          website: f.get("website"),
          monthlyPriceCents: Number(f.get("price")),
          coverId: cover,
          consent: f.get("consent") === "on",
        });
      }}
    >
      {cover && <img className="acc-cover-preview" alt="Cover preview" src={"/api/media/" + cover} />}
      <label className="acc-field">
        Cover image
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            try {
              if (e.target.files?.[0])
                setCover(await upload(e.target.files[0], "cover"));
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        />
      </label>
      <label className="acc-field">
        Biography
        <textarea
          name="bio"
          defaultValue={profile.bio ?? ""}
          maxLength={1500}
        />
      </label>
      <div className="acc-grid-2">
        <label className="acc-field">
          Category
          <select name="category" defaultValue={profile.category}>
            {[
              "Art & design",
              "Photography",
              "Music",
              "Wellness",
              "Food",
              "Lifestyle",
            ].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="acc-field">
          Location
          <input name="location" defaultValue={profile.location ?? ""} />
        </label>
        <label className="acc-field">
          Website
          <input name="website" type="url" defaultValue={profile.website ?? ""} />
        </label>
        <label className="acc-field">
          <span>
            Monthly price <small>In USD cents, for example 1000 = $10.00.</small>
          </span>
          <input
            name="price"
            type="number"
            min="0"
            max="100000"
            defaultValue={profile.monthlyPriceCents ?? 1000}
            required
          />
        </label>
      </div>
      <label className="acc-check">
        <input name="consent" type="checkbox" required />
        <span>I confirm I am an adult and have rights and consent to publish my content.</span>
      </label>
      <p className="acc-status">
        Verification status: {(profile.verification ?? "NOT_SUBMITTED").replaceAll("_", " ").toLowerCase()}.
        Production publishing requires operator verification.
      </p>
      {error && <p role="alert" className="acc-error">{error}</p>}
      <div className="acc-row">
        <button type="submit" className="ui-btn ui-btn--primary">Save creator profile</button>
      </div>
    </form>
  );
}

const ADMIN_TABS = ["users", "creators", "reports", "content", "transactions"];

export function AdminPanel({
  route,
  data,
  act,
}: {
  route: string;
  data: Administration;
  act: Act;
}) {
  const kind = route.split("/")[2] ?? "users";
  type AdminRow = {
    id: string;
    name?: string;
    preview?: string;
    reason?: string;
    username?: string;
    status?: string;
    role?: string;
    suspended?: boolean;
    body?: string;
    amountCents?: number;
    media?: { media: Attachment }[];
  };
  const rows: AdminRow[] =
    kind === "reports"
      ? data.reports
      : kind === "content"
        ? data.content
        : kind === "transactions"
          ? data.transactions
          : kind === "creators"
            ? data.users.filter((u) => u.creator)
            : data.users;
  return (
    <>
      <section className="ui-card" aria-labelledby="acc-admin-title">
        <div className="acc-head">
          <div className="acc-head__text">
            <h1 id="acc-admin-title">Admin · {kind}</h1>
            <p>
              {rows.length} {rows.length === 1 ? "record" : "records"}. Every action is written to the audit
              trail.
            </p>
          </div>
          <div className="acc-head__actions">
            <Link className="ui-btn ui-btn--secondary" href="/admin/moderation">
              Open admin console
            </Link>
          </div>
        </div>
        <nav className="ui-tabs" aria-label="Admin sections" style={{ borderTop: "1px solid var(--divider-soft)", padding: "0 8px" }}>
          {ADMIN_TABS.map((n) => (
            <Link
              href={"/admin/" + n}
              key={n}
              className="ui-tab"
              aria-selected={n === kind}
              aria-current={n === kind ? "page" : undefined}
              style={{ textTransform: "capitalize" }}
            >
              {n}
            </Link>
          ))}
        </nav>
      </section>
      <section className="ui-card" aria-label={"Platform " + kind}>
        {rows.length === 0 && <div className="ui-empty"><h2>Nothing here</h2><p>No {kind} to review right now.</p></div>}
        {rows.map((r) => (
          <article className="acc-admin-row" key={r.id}>
            <div className="acc-admin-row__head">
              <div className="acc-list__main">
                <h3>{r.name ?? r.preview ?? r.reason ?? r.id}</h3>
                <small>
                  {r.username && "@" + r.username} {r.role ?? ""}
                </small>
              </div>
              {r.status && <span className="acc-status-pill">{r.status.toLowerCase()}</span>}
              {r.suspended && <span className="acc-status-pill is-bad">suspended</span>}
            </div>
            {kind === "content" && (
              <>
                {r.body && <p>{r.body}</p>}
                <div className="acc-admin-media">
                  {r.media?.map((m: { media: Attachment }) =>
                    m.media.mime.startsWith("video") ? (
                      <video
                        key={m.media.id}
                        controls
                        src={"/api/media/" + m.media.id}
                      />
                    ) : (
                      <img
                        key={m.media.id}
                        alt="Moderation attachment"
                        src={"/api/media/" + m.media.id}
                      />
                    ),
                  )}
                </div>
              </>
            )}
            {kind === "transactions" ? (
              <p className="acc-amount">
                Sandbox ${((r.amountCents ?? 0) / 100).toFixed(2)}
              </p>
            ) : (
              <details>
                <summary>Moderate</summary>
                <form
                  className="acc-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    await act("admin/action", {
                      action: f.get("action"),
                      targetId: r.id,
                      role: f.get("role"),
                      note: f.get("note"),
                    });
                  }}
                >
                  <label className="acc-field">
                    Action
                    <select name="action">
                      {(kind === "content"
                        ? ["remove", "restore"]
                        : kind === "reports"
                          ? ["resolve", "dismiss"]
                          : kind === "creators"
                            ? ["approve", "reject", "suspend", "unsuspend", "role"]
                            : ["suspend", "unsuspend", "role"]
                      ).map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  {["users", "creators"].includes(kind) && (
                    <label className="acc-field">
                      Role (for role change)
                      <select name="role" defaultValue={r.role}>
                        {["SUBSCRIBER", "CREATOR", "ADMIN"].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="acc-field acc-wide">
                    Reason for audit log
                    <textarea name="note" minLength={5} maxLength={1000} required />
                  </label>
                  <div className="acc-wide">
                    <button type="submit" className="ui-btn ui-btn--primary">Apply moderation action</button>
                  </div>
                </form>
              </details>
            )}
          </article>
        ))}
      </section>
      <section className="ui-card" aria-labelledby="acc-audit">
        <div className="acc-card-pad" style={{ paddingBottom: 4 }}>
          <div className="ui-card__title"><h2 id="acc-audit">Recent audit trail</h2></div>
        </div>
        <ul className="acc-list">
          {data.audits.map((a) => (
            <li key={a.id}>
              <div className="acc-list__main">
                <b>{a.action}</b>
                <small>{a.detail}</small>
              </div>
              <small>{new Date(a.createdAt).toLocaleString()}</small>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
