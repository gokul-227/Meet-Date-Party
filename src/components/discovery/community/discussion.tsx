"use client";
import { ReportButton } from "@/components/safety/report-or-block";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { PostSocial, SeeMore } from "../soc-post";
import { Empty, ErrorBox, Skeleton, type UserCard, ago, label, useAction, useApi } from "../soc-ui";

export function Discussion({ slug, canPost, meId }: { slug: string; canPost: boolean; meId?: string }) {
  const { data, error, loading, reload } = useApi<{
    items: {
      id: string;
      body: string;
      author: UserCard;
      createdAt: string;
      likeCount: number;
      commentCount: number;
      mine: boolean;
    }[];
  }>(`communities/${slug}/posts`);
  const act = useAction();
  const [text, setText] = useState("");
  return (
    <div className="mdp-stack">
      {canPost && (
        <form
          className="mdp-card mdp-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act.run(`communities/${slug}/posts`, { body: text })) {
              setText("");
              reload();
            }
          }}
        >
          <label>
            Write something to the community
            <textarea
              rows={3}
              maxLength={5000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <ErrorBox error={act.error} />
          <button
            className="mdp-btn mdp-primary"
            disabled={act.busy || !text.trim()}
          >
            Post
          </button>
        </form>
      )}
      {loading ? (
        <Skeleton />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <Empty art="chat" title="No posts yet">
          {canPost
            ? "Start the conversation."
            : "Join to start the conversation."}
        </Empty>
      ) : (
        data.items.map((p) => (
          <article key={p.id} className="mdp-card">
            <div className="soc-row">
              <Avatar user={p.author} />
              <div className="soc-grow">
                <strong>{p.author.name}</strong>
                <div className="mdp-muted">{ago(p.createdAt)} ago</div>
              </div>
              {p.mine && (
                <button
                  className="mdp-btn"
                  onClick={async () => {
                    if (
                      await act.run(`communities/${slug}/posts-delete`, {
                        postId: p.id,
                      })
                    )
                      reload();
                  }}
                >
                  Delete
                </button>
              )}
              {meId && !p.mine && <ReportButton targetType="POST" targetId={p.id} person={p.author} onBlocked={reload} />}
            </div>
            <SeeMore text={p.body} />
            <PostSocial postId={p.id} commentCount={p.commentCount} meId={meId} />
          </article>
        ))
      )}
    </div>
  );
}

/** Reaction picker for a post (one reaction per user; picking another kind changes it). */
export function ReactionBar({ postId }: { postId: string }) {
  const { data, setData } = useApi<{
    counts: Record<string, number>;
    total: number;
    mine: string | null;
  }>(`social/reactions/${postId}`);
  const act = useAction();
  const kinds: [string, string][] = [
    ["LIKE", "👍"],
    ["LOVE", "❤️"],
    ["HAHA", "😆"],
    ["WOW", "😮"],
    ["SAD", "😢"],
    ["ANGRY", "😠"],
  ];
  async function react(kind: string) {
    const r = await act.run<{
      counts: Record<string, number>;
      total: number;
      mine: string | null;
    }>("social/react", { postId, kind: data?.mine === kind ? null : kind });
    if (r) setData(r);
  }
  return (
    <div className="soc-reactions" role="group" aria-label="Reactions">
      {kinds.map(([k, e]) => (
        <button
          key={k}
          type="button"
          className="soc-react"
          aria-pressed={data?.mine === k}
          aria-label={`${label(k)}${data?.counts[k] ? `, ${data.counts[k]}` : ""}`}
          disabled={act.busy}
          onClick={() => react(k)}
        >
          <span aria-hidden="true">{e}</span>
          {data?.counts[k] ? <small>{data.counts[k]}</small> : null}
        </button>
      ))}
      {act.error && <span className="mdp-error">{act.error}</span>}
    </div>
  );
}
