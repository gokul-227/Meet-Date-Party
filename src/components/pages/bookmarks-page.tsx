"use client";
import Link from "next/link";
import { Bookmark, CalendarDays, FileText, Handshake, Store, UsersRound } from "lucide-react";
import "./saved.css";

export const collections = [
  ["all", "Plans", Bookmark, "/events", "Browse events"],
  ["posts", "Posts", FileText, "/feed", "Browse feed"],
  ["EVENT", "Events", CalendarDays, "/events", "Browse events"],
  ["VENUE", "Places", Store, "/venues", "Find places"],
  ["COMMUNITY", "Communities", UsersRound, "/communities", "Find communities"],
  ["OUTING", "Outings", Handshake, "/go-together", "Find outings"],
] as const;

export function SavedHeader({ active, counts }: { active: string; counts?: Record<string, number> }) {
  return (
    <header className="saved-head">
      <h1>Saved</h1>
      <span>Only you can see these</span>
      <nav aria-label="Saved collections">
        {collections.map(([key, title, Icon]) => (
          <Link key={key} href={key === "all" ? "/saved" : "/saved?tab=" + key}
            aria-current={active === key ? "page" : undefined}>
            <Icon size={18} aria-hidden /><span>{title}{counts?.[key] ? " · " + counts[key] : ""}</span>
          </Link>
        ))}
      </nav>
    </header>
  );
}
