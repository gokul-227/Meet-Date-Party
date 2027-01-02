"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Bookmark, CalendarDays, FileText, Handshake, Store, UsersRound } from "lucide-react";
import { TitleBand } from "@/components/title-band/title-band";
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
  const total = counts && "all" in counts ? counts.all + (counts.posts ?? 0) : 0; // the posts view knows only its own count
  const tabs = useRef<HTMLElement>(null);
  // On phones the tabs are one sideways row: bring the open one into view without scrolling the page.
  useEffect(() => {
    const row = tabs.current, tab = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row && tab && row.scrollWidth > row.clientWidth) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [active]);
  return (
    <>
      <TitleBand title="Saved" tone="dusk" art="plans" sub={`Only you can see these${total ? ` · ${total} saved` : ""}`} />
      <nav ref={tabs} className="saved-tabs" aria-label="Saved collections">
        {collections.map(([key, title, Icon]) => (
          <Link key={key} href={key === "all" ? "/saved" : "/saved?tab=" + key} aria-current={active === key ? "page" : undefined}>
            <Icon size={18} aria-hidden />
            <span>{title}</span>
            {!!counts?.[key] && <b>{counts[key]}</b>}
          </Link>
        ))}
      </nav>
    </>
  );
}
