"use client";
import type { ReactNode } from "react";
import { MessageCircle, MoreHorizontal, Share2, ThumbsUp } from "lucide-react";
import { Card, CardHeader } from "./card";
import { Dropdown, type MenuItem } from "./dropdown";
import type { AvatarUser } from "./avatar";
import { cx } from "./cx";

const n = (v: number) => (v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "K" : String(v));

/** Shares a URL with the native share sheet, falling back to copying it. */
export async function shareLink(url: string, title?: string) {
  const full = new URL(url, location.origin).toString();
  if (navigator.share) {
    try {
      await navigator.share({ url: full, title });
      return "shared";
    } catch {
      return "cancelled";
    }
  }
  await navigator.clipboard?.writeText(full);
  return "copied";
}

/**
 * Feed post card: header (avatar, name, meta, overflow menu), text, media, counts row, Like/Comment/Share bar.
 * `children` render under the action bar (comments, editors).
 */
export function FeedPost({
  author,
  authorHref,
  meta,
  text,
  badges,
  media,
  likeCount = 0,
  commentCount = 0,
  liked = false,
  onLike,
  onComment,
  onShare,
  menu,
  children,
}: {
  author: NonNullable<AvatarUser>;
  authorHref?: string;
  meta?: ReactNode;
  text?: string | null;
  badges?: ReactNode;
  media?: ReactNode;
  likeCount?: number;
  commentCount?: number;
  liked?: boolean;
  onLike?: () => void;
  onComment?: () => void;
  onShare?: () => void;
  menu?: MenuItem[];
  children?: ReactNode;
}) {
  const shortText = !!text && text.length < 90 && !media;
  return (
    <Card as="article" className="ui-post">
      <CardHeader
        user={author}
        href={authorHref}
        meta={meta}
        menu={
          menu?.length ? (
            <Dropdown
              items={menu}
              trigger={(p) => (
                <button type="button" className="ui-btn ui-btn--ghost ui-btn--icon" aria-label="Post options" {...p}>
                  <MoreHorizontal size={20} />
                </button>
              )}
            />
          ) : null
        }
      />
      {badges && <div className="ui-post__badges">{badges}</div>}
      {text ? <p className={cx("ui-post__text", shortText && "ui-post__text--big")} data-tone={shortText ? [...text].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5 : undefined}>{text}</p> : <div style={{ height: 12 }} />}
      {media && <div className="ui-post__media">{media}</div>}
      {(likeCount > 0 || commentCount > 0) && (
        <div className="ui-post__counts">
          <span className="ui-post__counts-like">
            {likeCount > 0 && (
              <>
                <span className="ui-post__like-bubble" aria-hidden="true">
                  <ThumbsUp size={11} fill="currentColor" />
                </span>
                <span>
                  {n(likeCount)}
                  <span className="sr-only"> likes</span>
                </span>
              </>
            )}
          </span>
          {commentCount > 0 && (
            <button type="button" onClick={onComment}>
              {n(commentCount)} {commentCount === 1 ? "comment" : "comments"}
            </button>
          )}
        </div>
      )}
      <div className="ui-post__actions">
        <button type="button" className="ui-post__action" aria-pressed={liked} onClick={onLike}>
          <ThumbsUp size={20} fill={liked ? "currentColor" : "none"} aria-hidden="true" /> Like
        </button>
        <button type="button" className="ui-post__action" onClick={onComment}>
          <MessageCircle size={20} aria-hidden="true" /> Comment
        </button>
        {onShare && (
          <button type="button" className="ui-post__action" onClick={onShare}>
            <Share2 size={20} aria-hidden="true" /> Share
          </button>
        )}
      </div>
      {children && <div className="ui-post__extra">{children}</div>}
    </Card>
  );
}
