"use client";
// Phase 9 dating features: intentions, inclusive identity, prompts, prompt/photo
// comments, match expiry and message-first status, verification, safety tools.
// Option lists mirror modules/dating/src/server/features.ts (server validates).
import React, { useEffect, useState } from "react";
import { Clock, Copy, MessageSquareHeart, ShieldCheck } from "lucide-react";
import { api, post, patch, type Profile } from "./api";

export const INTENTION_LABELS: Record<string, string> = {
  long_term: "Long-term partner",
  long_term_open_short: "Long-term, open to short",
  short_term_fun: "Short-term fun",
  new_friends: "New friends",
  figuring_it_out: "Still figuring it out",
  event_companion: "Event companion",
};
export const PROMPT_TEXT: Record<string, string> = {
  simple_pleasures: "My simplest pleasures",
  green_flags: "Green flags I look for",
  typical_sunday: "A typical Sunday",
  best_travel: "The best trip I've taken",
  together_we: "Together we could",
  unusual_skill: "My most unusual skill",
  dating_me: "Dating me is like",
  first_date: "My ideal first date",
  looking_for: "I'm looking for",
  fun_fact: "A fun fact about me",
  hot_take: "My hottest take",
  comfort_food: "My go-to comfort food",
};
const GENDER_IDENTITIES = [
  "Woman",
  "Man",
  "Non-binary",
  "Trans woman",
  "Trans man",
  "Genderqueer",
  "Genderfluid",
  "Agender",
  "Two-Spirit",
];
const ORIENTATIONS = [
  "Straight",
  "Gay",
  "Lesbian",
  "Bisexual",
  "Pansexual",
  "Queer",
  "Asexual",
  "Demisexual",
  "Questioning",
];
export const REPORT_CATEGORIES: [string, string][] = [
  ["fake_profile", "Fake profile or catfishing"],
  ["harassment", "Harassment or threats"],
  ["inappropriate_content", "Inappropriate photos or messages"],
  ["scam_or_spam", "Scam, spam or asking for money"],
  ["underage", "May be under 18"],
  ["safety_concern", "Offline safety concern"],
  ["hate_speech", "Hate speech or discrimination"],
  ["other", "Something else"],
];

export function IntentionPill({ value }: { value?: string | null }) {
  return value ? (
    <span className="pill dating-intent">✦ {INTENTION_LABELS[value] || value}</span>
  ) : null;
}

/** Pronouns, identity, visible orientation, and prompts with optional reactions. */
export function ProfileExtras({
  p,
  onReact,
}: {
  p: Profile;
  onReact?: (target: { kind: "prompt" | "photo"; ref: string }, comment?: string) => Promise<void>;
}) {
  const [open, setOpen] = useState<string | null>(null),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false);
  const facts = [p.pronouns, p.gender_identity, p.orientation].filter(Boolean);
  async function send(target: { kind: "prompt" | "photo"; ref: string }) {
    if (!onReact) return;
    setBusy(true);
    try {
      await onReact(target, text.trim() || undefined);
      setOpen(null);
      setText("");
    } finally {
      setBusy(false);
    }
  }
  const reactForm = (key: string, target: { kind: "prompt" | "photo"; ref: string }, label: string) =>
    onReact &&
    (open === key ? (
      <form
        className="dating-react"
        onSubmit={(e) => {
          e.preventDefault();
          void send(target);
        }}
      >
        <label>
          Add a comment (optional)
          <input
            value={text}
            maxLength={300}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            placeholder="Say why this caught your eye"
          />
        </label>
        <button disabled={busy}>Send like</button>
        <button type="button" className="text-button" onClick={() => setOpen(null)}>
          Cancel
        </button>
      </form>
    ) : (
      <button className="text-button dating-react-open" aria-label={label} onClick={() => setOpen(key)}>
        <MessageSquareHeart size={16} /> Like or comment
      </button>
    ));
  return (
    <div className="dating-extras">
      {facts.length > 0 && (
        <p className="dating-identity" aria-label="Identity">
          {facts.join(" · ")}
        </p>
      )}
      {(p.prompts || []).map((pr: { id: string; answer: string }) => (
        <div className="dating-prompt" key={pr.id}>
          <span className="eyebrow">{PROMPT_TEXT[pr.id] || pr.id}</span>
          <p>{pr.answer}</p>
          {reactForm("prompt:" + pr.id, { kind: "prompt", ref: pr.id }, "Like or comment on prompt " + (PROMPT_TEXT[pr.id] || pr.id))}
        </div>
      ))}
      {onReact && p.photos?.[0] && (
        <div className="dating-prompt">
          <span className="eyebrow">Their main photo</span>
          {reactForm("photo:" + p.photos[0].id, { kind: "photo", ref: p.photos[0].id }, "Like or comment on main photo")}
        </div>
      )}
    </div>
  );
}

/** Identity, intention and prompts fields for the profile editor. */
export function IdentityFields({ p, set }: { p: Profile; set: (k: string, v: any) => void }) {
  return (
    <fieldset className="dating-identity-fields">
      <legend>Identity (optional)</legend>
      <label>
        Gender identity
        <input
          list="dating-gender-identities"
          maxLength={40}
          value={p.gender_identity || ""}
          onChange={(e) => set("gender_identity", e.target.value)}
          placeholder="Choose or type your own"
        />
        <datalist id="dating-gender-identities">
          {GENDER_IDENTITIES.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </label>
      <label>
        Pronouns
        <input
          maxLength={30}
          value={p.pronouns || ""}
          onChange={(e) => set("pronouns", e.target.value)}
          placeholder="e.g. she/her, they/them"
        />
      </label>
      <label>
        Sexual orientation
        <input
          list="dating-orientations"
          maxLength={40}
          value={p.orientation || ""}
          onChange={(e) => set("orientation", e.target.value)}
        />
        <datalist id="dating-orientations">
          {ORIENTATIONS.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </label>
      <label className="check-row">
        <input
          type="checkbox"
          checked={Boolean(p.orientation_visible)}
          onChange={(e) => set("orientation_visible", e.target.checked)}
        />
        Show my orientation on my profile (private by default)
      </label>
      <p className="muted">
        &ldquo;Gender&rdquo; above decides which discovery group you appear in; your identity is what people see.
      </p>
    </fieldset>
  );
}
export function IntentionField({ p, set }: { p: Profile; set: (k: string, v: any) => void }) {
  return (
    <label>
      What are you looking for?
      <select value={p.intention || ""} onChange={(e) => set("intention", e.target.value || null)}>
        <option value="">Prefer not to say</option>
        {Object.entries(INTENTION_LABELS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export function PromptsEditor({
  value,
  onChange,
}: {
  value: { id: string; answer: string }[];
  onChange: (v: { id: string; answer: string }[]) => void;
}) {
  const used = value.map((x) => x.id);
  const free = Object.keys(PROMPT_TEXT).filter((k) => !used.includes(k));
  return (
    <fieldset className="dating-prompts-editor">
      <legend>Profile prompts ({value.length} of 3)</legend>
      {value.map((pr, i) => (
        <div key={pr.id} className="dating-prompt">
          <label>
            {PROMPT_TEXT[pr.id]}
            <textarea
              maxLength={300}
              value={pr.answer}
              onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))}
            />
          </label>
          <button type="button" className="text-button" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            Remove prompt
          </button>
        </div>
      ))}
      {value.length < 3 ? (
        <label>
          Add a prompt
          <select
            value=""
            onChange={(e) => e.target.value && onChange([...value, { id: e.target.value, answer: "" }])}
          >
            <option value="">Choose a prompt…</option>
            {free.map((k) => (
              <option key={k} value={k}>
                {PROMPT_TEXT[k]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="muted">You&apos;ve chosen three prompts. Remove one to pick another.</p>
      )}
    </fieldset>
  );
}

/** Intention filters for discovery preferences. */
export function IntentPreferences({ p, setP }: { p: any; setP: (v: any) => void }) {
  const wanted: string[] = p.intentions || [];
  return (
    <fieldset>
      <legend>Relationship intentions</legend>
      <p className="muted">
        Matching intentions are shown first, compatible ones next. Leave all unticked to see everyone.
      </p>
      {Object.entries(INTENTION_LABELS).map(([k, v]) => (
        <label className="check-row" key={k}>
          <input
            type="checkbox"
            checked={wanted.includes(k)}
            onChange={(e) =>
              setP({ ...p, intentions: e.target.checked ? [...wanted, k] : wanted.filter((x) => x !== k) })
            }
          />
          {v}
        </label>
      ))}
      <label className="check-row">
        <input
          type="checkbox"
          checked={Boolean(p.only_matching_intentions)}
          onChange={(e) => setP({ ...p, only_matching_intentions: e.target.checked })}
        />
        Only show people whose intentions match or are compatible with mine
      </label>
    </fieldset>
  );
}

export function MessageFirstSetting({ me, update }: { me: Profile; update: (d: unknown) => Promise<void> }) {
  return (
    <label className="check-row">
      <input type="checkbox" checked={Boolean(me.message_first)} onChange={(e) => update({ message_first: e.target.checked })} />
      I message first. When both people choose this, whoever liked first sends the opening message.
    </label>
  );
}

function remaining(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "less than a minute";
  const h = Math.floor(ms / 3600000);
  return h >= 1 ? `${h}h` : `${Math.ceil(ms / 60000)}m`;
}
/** Expiry / message-first banner for a match, with the one-time extend. */
export function MatchStatus({ match, onChange }: { match: any; onChange: () => Promise<void> | void }) {
  const [error, setError] = useState("");
  if (!match) return null;
  return (
    <div className="dating-match-status" role="status">
      {match.state === "expired" ? (
        <p>
          <Clock size={15} /> This match expired because nobody said hello within 72 hours.
        </p>
      ) : match.state === "pending" ? (
        <p>
          <Clock size={15} /> Say hello within {remaining(match.expires_at)} or this match expires.
          {match.can_extend && (
            <button
              className="text-button"
              onClick={async () => {
                try {
                  await post("/matches/" + match.id + "/extend");
                  await onChange();
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              Extend 72h (once)
            </button>
          )}
        </p>
      ) : null}
      {match.message_first_rule && !match.can_message && match.state !== "expired" && (
        <p>You both chose &ldquo;I message first&rdquo;. They liked you first, so they&apos;ll open the conversation.</p>
      )}
      {match.message_first_rule && match.can_message && (
        <p>You both chose &ldquo;I message first&rdquo;. You liked first, so the opening move is yours.</p>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

export function VerificationPanel({ me }: { me: Profile }) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [photo, setPhoto] = useState("");
  const approved = (me.photos || []).filter((x: any) => x.moderation_status === "approved");
  const load = () =>
    api("/verification")
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  const status = data?.verified ? "verified" : data?.latest?.status;
  return (
    <div className="form-panel">
      <ShieldCheck size={30} />
      <h2>Photo verification</h2>
      <p>
        Ask our team to confirm your profile photo is really you. Verified profiles show a check mark.
      </p>
      {!data && !error && <p className="muted">Loading verification status…</p>}
      {status && <p>Status: <strong>{status}</strong></p>}
      {data && !data.verified && status !== "pending" && (
        approved.length ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await post("/verification/photo", { photoId: photo || approved[0].id });
                await load();
                setError("");
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            <label>
              Photo to verify
              <select value={photo || approved[0].id} onChange={(e) => setPhoto(e.target.value)}>
                {approved.map((x: any, i: number) => (
                  <option key={x.id} value={x.id}>
                    Photo {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <button>{status === "rejected" ? "Request again" : "Request verification"}</button>
          </form>
        ) : (
          <p className="muted">Add an approved photo to your profile to request verification.</p>
        )
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

export function SafetyTips() {
  return (
    <div className="form-panel dating-tips">
      <h2>Safety tips</h2>
      <ul>
        <li>Keep chatting in the app until you feel comfortable; don&apos;t share your address, workplace or finances early.</li>
        <li>Look for the verified check, and suggest a quick video call before meeting.</li>
        <li>Meet in a busy public place and arrange your own transport there and back.</li>
        <li>Tell a friend your plans. Use &ldquo;Share date plans&rdquo; below to copy a summary for them.</li>
        <li>Never send money or gift cards to someone you haven&apos;t met, whatever the story.</li>
        <li>Stay in control of drinks and leave whenever you want; you never owe anyone your time.</li>
        <li>Block and report anyone who pressures you, asks for money or seems underage.</li>
      </ul>
    </div>
  );
}

/** Builds a plain-text summary for the user to copy; nothing is sent anywhere. */
export function DatePlans({ matches }: { matches: any[] }) {
  const [who, setWho] = useState(""),
    [where, setWhere] = useState(""),
    [when, setWhen] = useState(""),
    [checkIn, setCheckIn] = useState(""),
    [copied, setCopied] = useState("");
  const name = matches.find((m) => m.id === who)?.profile?.name || who;
  const summary = [
    "My date plans",
    name && `Meeting: ${name}`,
    where && `Where: ${where}`,
    when && `When: ${new Date(when).toLocaleString("en-GB")}`,
    checkIn && `I'll check in with you by: ${checkIn}`,
    "If you don't hear from me, please call me.",
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <div className="form-panel">
      <h2>Share date plans</h2>
      <p className="muted">Create a summary to copy into a message to someone you trust. We never send it for you.</p>
      <label>
        Who are you meeting?
        <select value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Choose a connection</option>
          {matches.map((m) => (
            <option key={m.id} value={m.id}>
              {m.profile?.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Where (public place)
        <input value={where} maxLength={120} onChange={(e) => setWhere(e.target.value)} />
      </label>
      <label>
        When
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      </label>
      <label>
        Check-in time
        <input value={checkIn} maxLength={40} placeholder="e.g. 10pm" onChange={(e) => setCheckIn(e.target.value)} />
      </label>
      <label>
        Summary
        <textarea readOnly value={summary} rows={6} />
      </label>
      <button
        type="button"
        disabled={!where || !when}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(summary);
            setCopied("Copied. Paste it into a message to a friend.");
          } catch {
            setCopied("Copy unavailable here. Select the summary text and copy it manually.");
          }
        }}
      >
        <Copy size={16} /> Copy summary
      </button>
      {!where || !when ? <p className="muted">Add a place and time to copy.</p> : null}
      {copied && <p className="success" role="status">{copied}</p>}
    </div>
  );
}

export function VerificationReview({ items, onChange }: { items: any[]; onChange: () => Promise<void> | void }) {
  const [reason, setReason] = useState(""),
    [error, setError] = useState("");
  return (
    <>
      <h2>Photo verification requests</h2>
      {!items.length && <p className="muted">No pending verification requests. Members request them from the Safety page.</p>}
      {items.length > 0 && (
        <label>
          Review note (required, 5+ characters)
          <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      {items.map((v) => (
        <div className="notification" key={v.id}>
          {v.photo_id && <img src={"/api/dating/v1/media/" + v.photo_id} alt={"Verification photo for " + v.name} width={64} height={64} />}
          <div>
            <strong>{v.name}</strong>
            <p>Requested {new Date(v.created_at).toLocaleString("en-GB")}</p>
          </div>
          {(["verified", "rejected"] as const).map((status) => (
            <button
              key={status}
              className="text-button"
              disabled={reason.trim().length < 5}
              onClick={async () => {
                try {
                  await patch("/admin/verifications/" + v.id, { status, reason });
                  setError("");
                  await onChange();
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              {status === "verified" ? "Approve" : "Reject"}
            </button>
          ))}
        </div>
      ))}
      {error && <p className="error">{error}</p>}
    </>
  );
}
