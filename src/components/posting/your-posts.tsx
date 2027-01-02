"use client";
// Your posts: a compact heading with real totals, the post starter, the member's posts newest first,
// and next steps beside them on wide screens (the same reading column as Saved posts).
import Link from "next/link";
import type { ReactNode } from "react";
import { BarChart3, FileText, Sparkles, UserRound } from "lucide-react";
import type { Page, Post } from "@/lib/types";
import { SuggestedCreators } from "../suggestions";
import { ToolHead } from "../creator/tool-head";
import "../pages/saved.css";
import "./your-posts.css";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function summary(page?: Page<Post>) {
  if (!page) return "Loading your posts…";
  const items = page.items;
  if (!items.length) return "Nothing posted yet. What you share shows here, newest first.";
  const likes = items.reduce((n, p) => n + p.likeCount, 0);
  const comments = items.reduce((n, p) => n + p.commentCount, 0);
  return [page.nextCursor ? `Latest ${plural(items.length, "post")}` : plural(items.length, "post"), plural(likes, "like"), plural(comments, "comment")].join(" · ");
}

export function YourPosts({ page, creator, username, children }: { page?: Page<Post>; creator: boolean; username?: string; children: ReactNode }) {
  const next = creator
    ? [
        { href: "/creator/analytics", icon: BarChart3, title: "See how your posts do", what: "Likes, comments and followers over time." },
        ...(username ? [{ href: "/" + username, icon: UserRound, title: "Open your public page", what: "What followers see when they visit you." }] : []),
      ]
    : [{ href: "/creator/settings", icon: Sparkles, title: "Become a creator", what: "A public page with followers. You do not need it to post." }];
  return (
    <div className="saved-reading yp">
      <div className="saved-stream">
        <ToolHead icon={<FileText size={22} />} title="Your posts" sub={summary(page)} />
        {children}
      </div>
      <aside className="saved-stream" aria-label="Next steps">
        {next.map(({ href, icon: Icon, title, what }) => (
          <Link key={href} className="yp-next" href={href}>
            <span aria-hidden="true">
              <Icon size={22} />
            </span>
            <span>
              <b>{title}</b>
              <small>{what}</small>
            </span>
          </Link>
        ))}
        <SuggestedCreators />
      </aside>
    </div>
  );
}
