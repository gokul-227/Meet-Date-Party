"use client";
// Facebook-style post card pieces: "See more" truncation, reaction summary with who-reacted list, inline comments.
import { useState } from "react";
import { MessageCircle, Smile, ThumbsUp } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { ErrorBox, type UserCard, ago, label, useAction, useApi } from "./soc-ui";
import { ReportButton } from "@/components/safety/report-or-block";

const EMOJI: Record<string, string> = { LIKE: "👍", LOVE: "❤️", HAHA: "😆", WOW: "😮", SAD: "😢", ANGRY: "😠" };

export function SeeMore({ text, limit = 320 }: { text: string; limit?: number }) {
  const [open, setOpen] = useState(false);
  if (text.length <= limit) return <p className="soc-pre">{text}</p>;
  return (
    <p className="soc-pre">
      {open ? text : text.slice(0, limit).trimEnd() + "… "}
      <button type="button" className="soc-seemore" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? " See less" : "See more"}
      </button>
    </p>
  );
}

type Summary = { counts: Record<string, number>; total: number; mine: string | null };
export function PostSocial({ postId, commentCount, meId }: { postId: string; commentCount: number; meId?: string }) {
  const sum = useApi<Summary>(`social/reactions/${postId}`);
  const [who, setWho] = useState(false),
    [comments, setComments] = useState(false),
    [picker, setPicker] = useState(false),
    [added, setAdded] = useState(0);
  const count = commentCount + added;
  const reactors = useApi<{ items: { user: UserCard; kind: string }[] }>(who ? `social/reactors/${postId}` : null);
  const act = useAction();
  const s = sum.data;
  const top = s ? Object.entries(s.counts).sort((a, b) => b[1] - a[1]).slice(0, 3) : [];
  async function react(kind: string | null) {
    setPicker(false);
    const r = await act.run<Summary>("social/react", { postId, kind });
    if (r) sum.setData(r);
  }
  return (
    <div>
      <div className="soc-summary">
        {s && s.total > 0 ? (
          <button type="button" aria-expanded={who} onClick={() => setWho(!who)}>
            {top.map(([k]) => EMOJI[k]).join("")} {s.total} {s.total === 1 ? "person" : "people"}
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => setComments(!comments)}>
          {count} comment{count === 1 ? "" : "s"}
        </button>
      </div>
      {who && (
        <div className="soc-reactors" aria-label="People who reacted">
          {reactors.data?.items.map((r) => (
            <div key={r.user.id} className="soc-row">
              <Avatar user={r.user} /> {r.user.name} <span aria-label={r.kind}>{EMOJI[r.kind]}</span>
            </div>
          ))}
        </div>
      )}
      <div className="soc-reactions" role="group" aria-label="Post actions">
        <button type="button" className="soc-react" aria-pressed={!!s?.mine} disabled={act.busy} onClick={() => react(s?.mine ? null : "LIKE")}>
          {s?.mine ? (
            `${EMOJI[s.mine]} ${label(s.mine)}`
          ) : (
            <>
              <ThumbsUp size={18} aria-hidden="true" /> Like
            </>
          )}
        </button>
        <button type="button" className="soc-react" aria-expanded={picker} aria-haspopup="true" onClick={() => setPicker(!picker)}>
          <Smile size={18} aria-hidden="true" /> React
        </button>
        <button type="button" className="soc-react" aria-expanded={comments} onClick={() => setComments(!comments)}>
          <MessageCircle size={18} aria-hidden="true" /> Comment
        </button>
        {picker &&
          Object.entries(EMOJI).map(([k, e]) => (
            <button key={k} type="button" className="soc-react" aria-pressed={s?.mine === k} aria-label={k.toLowerCase()} onClick={() => react(s?.mine === k ? null : k)}>
              {e}
            </button>
          ))}
      </div>
      <ErrorBox error={act.error} />
      {comments && <InlineComments postId={postId} meId={meId} onAdded={() => setAdded((n) => n + 1)} />}
    </div>
  );
}

function InlineComments({ postId, meId, onAdded }: { postId: string; meId?: string; onAdded?: () => void }) {
  const { data, error, reload } = useApi<{ items: { id: string; body: string; author: UserCard; createdAt: string }[] }>(`social/comments/${postId}`);
  const act = useAction();
  const [text, setText] = useState("");
  return (
    <div className="soc-inline-comments">
      <ErrorBox error={error} />
      {data?.items.map((c) => (
        <div key={c.id} className="soc-row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
          <Avatar user={c.author} />
          <div>
            <div className="soc-comment-bubble">
              <strong>{c.author.name}</strong>
              <div>{c.body}</div>
            </div>
            <span className="mdp-muted soc-small">{ago(c.createdAt)}</span>
            {meId && c.author.id !== meId && (
              <ReportButton targetType="COMMENT" targetId={c.id} person={c.author} label="Report" className="soc-msg-report" onBlocked={reload} />
            )}
          </div>
        </div>
      ))}
      <form
        className="soc-row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act.run(`social/comments/${postId}`, { body: text })) {
            setText("");
            onAdded?.();
            reload();
          }
        }}
      >
        <label className="soc-sr" htmlFor={`ic-${postId}`}>
          Write a comment
        </label>
        <input id={`ic-${postId}`} className="soc-input soc-grow" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a comment…" />
        <button className="mdp-btn mdp-primary" disabled={act.busy || !text.trim()}>
          Send
        </button>
      </form>
      <ErrorBox error={act.error} />
    </div>
  );
}
