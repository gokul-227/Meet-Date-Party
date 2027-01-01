"use client";
/* Covers are authenticated no-store media; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import { HeadArt } from "@/components/artwork/head-art";
import { creatorCoverPath, wideCover } from "@/lib/media/covers";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, Search, UserCheck, UserPlus, Users } from "lucide-react";
import { useAuthState, useRequireAuth } from "@/components/auth-gate";
import { api } from "@/lib/client";
import type { Creator } from "@/lib/types";
import { SuggestedCommunities, SuggestedEvents } from "../suggestions";
import { Avatar, Button, Card, Chip, EmptyState, ListSkeleton, PillRow, useToast } from "../ui";
import "./pages.css";
import "@/app/detail-pages.css";
import "./creators-follow.css";

const BASE_CATEGORIES = ["Art & design", "Photography", "Music", "Wellness", "Food"];

/** /creators and /explore: searchable creator grid with category chips. Both addresses open the same page. */
export function CreatorsPage({ creators, loading }: { creators: Creator[]; loading: boolean }) {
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
            <Users size={22} />
          </span>
          <div>
            <h1>Creators</h1>
            <p>Follow people who make things you love.</p>
          </div>
        </div>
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
            <CreatorCard c={c} key={c.id} />
          ))}
        </div>
        {rows.length < 4 && <SuggestedCommunities limit={3} />}
        {rows.length < 7 && <SuggestedEvents className="mdp-grow" limit={3} />}
        </>
      )}
    </div>
  );
}

/** One creator: the card opens their page; Follow works right here, so following several people takes one tap each. */
function CreatorCard({ c }: { c: Creator }) {
  const { signedIn } = useAuthState();
  const gate = useRequireAuth();
  const toast = useToast();
  const [following, setFollowing] = useState(c.following);
  const [count, setCount] = useState(c.followerCount);
  const [busy, setBusy] = useState(false);
  const follow = async () => {
    if (!signedIn)
      return gate({ action: "follow", target: c.name, payload: { kind: "api", path: "follow", body: { creatorId: c.id, following: true } } });
    setBusy(true);
    try {
      const r = await api<{ following: boolean }>("follow", { creatorId: c.id, following: !following });
      if (r.following !== following) setCount((n) => n + (r.following ? 1 : -1));
      setFollowing(r.following);
      toast(r.following ? `You follow ${c.name}. Their public posts show on Home.` : `You no longer follow ${c.name}`, "success");
    } catch (e) {
      toast((e as Error).message || "Couldn't follow. Try again.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
            <article className="ui-card pg-creator pg-creator--follow">
              <div className="pg-creator__cover">
                <img alt="" loading="lazy" src={c.coverId ? "/api/media/" + c.coverId : wideCover(creatorCoverPath(c))} />
              </div>
              <Avatar user={c} size={72} ring className="pg-creator__avatar" />
              <div className="pg-creator__body">
                <h2>
                  <Link className="pg-creator__link" href={"/" + c.username}>
                    {c.name}
                  </Link>
                  {c.verification === "APPROVED" && <BadgeCheck size={16} aria-label="Verified creator" />}
                </h2>
                <small>
                  @{c.username} · {c.category}
                </small>
                <p>{c.bio}</p>
                <div className="pg-creator__foot">
                  <span>
                    {count} {count === 1 ? "follower" : "followers"}
                    <br />
                    <b>{!c.sandboxCheckout ? "Free during launch" : c.monthlyPriceCents ? "€" + (c.monthlyPriceCents / 100).toFixed(2) + "/mo" : "Free"}</b>
                  </span>
                  <Button
                    size="sm"
                    className="pg-creator__follow"
                    variant={following ? "secondary" : "primary"}
                    icon={following ? <UserCheck size={16} /> : <UserPlus size={16} />}
                    aria-pressed={following}
                    aria-label={(following ? "Following " : "Follow ") + c.name}
                    loading={busy}
                    onClick={follow}
                  >
                    {following ? "Following" : "Follow"}
                  </Button>
                </div>
              </div>
            </article>
  );
}
