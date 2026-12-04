"use client";
import type { ReactNode } from "react";
import { Bookmark } from "lucide-react";
import { Card } from "../ui";
import "./pages.css";

/** /bookmarks: a "Saved" header card above the saved posts (rendered by the shared feed as children). */
export function BookmarksPage({ count, children }: { count?: number; children: ReactNode }) {
  return (
    <div className="pg-saved">
      <Card pad className="pg-head">
        <div className="pg-head__row">
          <span className="pg-head__icon" aria-hidden="true">
            <Bookmark size={22} />
          </span>
          <div>
            <h1>Saved</h1>
            <p>{count ? `${count} saved post${count === 1 ? "" : "s"}. Only you can see these.` : "Only you can see what you save."}</p>
          </div>
        </div>
      </Card>
      {children}
    </div>
  );
}
