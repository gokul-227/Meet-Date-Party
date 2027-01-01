"use client";
/* Covers are authenticated no-store media; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import { HeadArt } from "@/components/artwork/head-art";
import { creatorCoverPath, wideCover } from "@/lib/media/covers";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, CalendarDays, Compass, Search, Store, Users, UsersRound } from "lucide-react";
import type { Creator } from "@/lib/types";
import { SuggestedCommunities, SuggestedEvents } from "../suggestions";
import { Avatar, Card, Chip, EmptyState, ListSkeleton, PillRow } from "../ui";
import "./pages.css";
import "@/app/detail-pages.css";

const BASE_CATEGORIES = ["Art & design", "Photography", "Music", "Wellness", "Food"];

/** /creators and /explore: searchable creator grid with category chips. /explore adds shortcuts to the rest of the app. */
export function CreatorsPage({ creators, loading, explore = false }: { creators: Creator[]; loading: boolean; explore?: boolean }) {
  const params = useSearchParams();
  // Seeded from ?q= on mount; the route change remounts this component, so no effect is needed.
  const [q, setQ] = useState(() => params.get("q") ?? "");
  const [cat, setCat] = useState("All");
  const needle = q.trim().toLowerCase();
  // Chips: the usual categories plus any category a creator actually uses.
  const CATEGORIES = ["All", ...new Set([...BASE_CATEGORIES, ...creators.map((c) => c.category).filter(Boolean)])];
  const rows = creators.filter(
    (c) =>
      (cat === "All" || c.category === cat) &&
      (!needle || (c.name + " " + c.username + " " + c.category + " " + c.bio).toLowerCase().includes(needle)),
  );
  return (
    <div className="mdp-fill mdp-directory">
      <Card pad className="pg-head">
        <div className="pg-head__row">
          <span className="pg-head__icon" aria-hidden="true">
            {explore ? <Compass size={22} /> : <Users size={22} />}
          </span>
          <div>
            <h1>{explore ? "Explore" : "Creators"}</h1>
            <p>
              {explore
                ? "Creators to follow, plus what's on around you."
                : "Find people who make things you love, then follow their updates."}
            </p>
          </div>
        </div>
        {explore && (
          <nav className="pg-shortcuts" aria-label="Explore more">
            <Link href="/events"><CalendarDays size={18} aria-hidden="true" /> Events</Link>
            <Link href="/venues"><Store size={18} aria-hidden="true" /> Places</Link>
            <Link href="/communities"><UsersRound size={18} aria-hidden="true" /> Communities</Link>
            <Link href="/discover/search"><Search size={18} aria-hidden="true" /> Search everything</Link>
          </nav>
        )}
        <label className="pg-search">
          <Search size={18} aria-hidden="true" />
          <span className="pg-sr">Search creators</span>
          <input type="search" name="q" placeholder="Search creators" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <PillRow label="Categories">
          {CATEGORIES.map((c) => (
            <Chip key={c} active={cat === c} onClick={() => setCat(c)}>
              {c}
            </Chip>
          ))}
        </PillRow>
        <HeadArt name="party" priority />
      </Card>
      {loading && !creators.length ? (
        <Card pad>
          <ListSkeleton rows={4} />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            art="search"
            title={creators.length ? "No creators match" : "No creators yet"}
            action={needle || cat !== "All" ? { label: "Clear filters", onClick: () => { setQ(""); setCat("All"); } } : undefined}
          >
            {creators.length ? "Try another name or clear the category filter." : "Creators who join will show up here."}
          </EmptyState>
        </Card>
      ) : (
        <>
        <div className="pg-creator-grid">
          {rows.map((c) => (
            <Link className="ui-card pg-creator" href={"/" + c.username} key={c.id}>
              <div className="pg-creator__cover">
                <img alt="" loading="lazy" src={c.coverId ? "/api/media/" + c.coverId : wideCover(creatorCoverPath(c))} />
              </div>
              <Avatar user={c} size={72} ring className="pg-creator__avatar" />
              <div className="pg-creator__body">
                <h2>
                  {c.name}
                  {c.verification === "APPROVED" && <BadgeCheck size={16} aria-label="Verified creator" />}
                </h2>
                <small>
                  @{c.username} · {c.category}
                </small>
                <p>{c.bio}</p>
                <div className="pg-creator__foot">
                  <span>{c.followerCount} {c.followerCount === 1 ? "follower" : "followers"}</span>
                  <b>{!c.sandboxCheckout ? "Free during launch" : c.monthlyPriceCents ? "€" + (c.monthlyPriceCents / 100).toFixed(2) + "/mo" : "Free"}</b>
                </div>
              </div>
            </Link>
          ))}
        </div>
        {rows.length < 4 && <SuggestedCommunities limit={3} />}
        {rows.length < 7 && <SuggestedEvents className="mdp-grow" limit={3} />}
        </>
      )}
    </div>
  );
}
