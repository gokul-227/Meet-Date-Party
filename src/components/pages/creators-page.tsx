"use client";
/* Covers are authenticated no-store media; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, Search, Users } from "lucide-react";
import type { Creator } from "@/lib/types";
import { Avatar, Card, Chip, EmptyState, ListSkeleton, PillRow } from "../ui";
import "./pages.css";

const CATEGORIES = ["All", "Art & design", "Photography", "Music", "Wellness", "Food"];

/** /explore, /creators and /search: searchable creator grid with category chips. */
export function CreatorsPage({ creators, loading }: { creators: Creator[]; loading: boolean }) {
  const params = useSearchParams();
  // Seeded from ?q= on mount; the route change remounts this component, so no effect is needed.
  const [q, setQ] = useState(() => params.get("q") ?? "");
  const [cat, setCat] = useState("All");
  const needle = q.trim().toLowerCase();
  const rows = creators.filter(
    (c) =>
      (cat === "All" || c.category === cat) &&
      (!needle || (c.name + " " + c.username + " " + c.category + " " + c.bio).toLowerCase().includes(needle)),
  );
  return (
    <div className="pg-stack">
      <Card pad className="pg-head">
        <div className="pg-head__row">
          <span className="pg-head__icon" aria-hidden="true">
            <Users size={22} />
          </span>
          <div>
            <h1>Creators</h1>
            <p>Find people who make things you love, then follow or subscribe.</p>
          </div>
        </div>
        <label className="pg-search">
          <Search size={18} aria-hidden="true" />
          <span className="pg-sr">Search creators</span>
          <input type="search" placeholder="Search creators" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <PillRow label="Categories">
          {CATEGORIES.map((c) => (
            <Chip key={c} active={cat === c} onClick={() => setCat(c)}>
              {c}
            </Chip>
          ))}
        </PillRow>
      </Card>
      {loading && !creators.length ? (
        <Card pad>
          <ListSkeleton rows={4} />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Search size={28} />} title="No creators match">
            Try another name or clear the category filter.
          </EmptyState>
        </Card>
      ) : (
        <div className="pg-creator-grid">
          {rows.map((c) => (
            <Link className="ui-card pg-creator" href={"/" + c.username} key={c.id}>
              <div className="pg-creator__cover">
                {c.coverId ? <img alt="" src={"/api/media/" + c.coverId} /> : null}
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
                  <span>{c.followerCount} followers</span>
                  <b>{c.monthlyPriceCents ? "$" + (c.monthlyPriceCents / 100).toFixed(2) + "/mo" : "Free"}</b>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
