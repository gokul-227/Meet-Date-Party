"use client";
import { HeadArt } from "@/components/artwork/head-art";
import type { ReactNode } from "react";
import { Bookmark, CalendarDays } from "lucide-react";
import { SuggestedCreators } from "../suggestions";
import { Button, Card } from "../ui";
import "./pages.css";

/** /bookmarks: a "Saved" header card above the saved posts (rendered by the shared feed as children). */
export function BookmarksPage({ count, children }: { count?: number; children: ReactNode }) {
  return (
    <div className="mdp-fill">
      <Card pad className="pg-head">
        <div className="pg-head__row">
          <span className="pg-head__icon" aria-hidden="true">
            <Bookmark size={22} />
          </span>
          <div>
            <h1>Saved posts</h1>
            <p>{count ? `${count} saved post${count === 1 ? "" : "s"}. Only you can see these.` : "Only you can see what you save."}</p>
          </div>
          <Button className="pg-head__end" href="/saved" icon={<CalendarDays size={18} />}>
            Saved events and places
          </Button>
        </div>
        <HeadArt name="plans" priority />
      </Card>
      {children}
      {count !== undefined && count < 2 && <SuggestedCreators />}
    </div>
  );
}
