"use client";
// Real suggestions for short or empty pages: events this weekend, creators and communities. Each block reads the
// same public lists as the main pages and renders nothing when there is nothing to suggest.
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { communityCover } from "@/lib/media/covers";
import { isOfficial, memberText } from "@/lib/official";
import type { Creator } from "@/lib/types";
import { useCity } from "./discovery/shell-widgets";
import { MiniEventTile } from "./onboarding/mini-event";
import { RemoteImg } from "./remote-img";
import { Avatar, Button, Card, CardTitle, Skeleton } from "./ui";
import "./onboarding/onboarding.css";
import "./suggestions.css";

type Ev = { id: string; slug: string; title: string; startsAt: string; timezone: string; venueName: string; imageUrl: string; category: string; city: { name: string } | null };
type Comm = { id: string; slug: string; name: string; category: string; memberCount: number; city: { slug: string; name: string } | null; owner?: { username?: string } };

/** null while loading, [] when the list is empty or could not be loaded (suggestions never block a page). */
function useList<T>(path: string, pick: (r: never) => T[]): T[] | null {
  const [state, setState] = useState<{ path: string; rows: T[] } | null>(null);
  useEffect(() => {
    let live = true;
    api<never>(path)
      .then((r) => live && setState({ path, rows: pick(r) }))
      .catch(() => live && setState({ path, rows: [] }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `pick` is a constant arrow at every call site
  }, [path]);
  return state?.path === path ? state.rows : null;
}
function Tiles({ n }: { n: number }) {
  return (
    <div className="sg-grid" role="status" aria-busy="true" aria-label="Loading suggestions">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="sg-skel">
          <Skeleton height={120} />
          <Skeleton width="50%" height={12} />
          <Skeleton width="85%" height={15} />
        </div>
      ))}
    </div>
  );
}

/** Events this weekend in the chosen city (worldwide without one). */
export function SuggestedEvents({ limit = 6, className = "" }: { limit?: number; className?: string }) {
  const city = useCity();
  const rows = useList<Ev>(`events?${city ? `city=${city.slug}&` : ""}preset=weekend&sort=popularity&limit=${limit}`, (r: { items: Ev[] }) => r.items);
  if (rows && !rows.length) return null;
  return (
    <Card pad className={className} aria-label="Suggested events">
      <CardTitle action={{ label: "See all", href: "/events?preset=weekend" }}>This weekend{city ? ` in ${city.name}` : ""}</CardTitle>
      {!rows ? (
        <Tiles n={limit} />
      ) : (
        <div className="sg-grid">
          {rows.map((e) => (
            <MiniEventTile key={e.id} e={{ ...e, place: e.venueName || e.city?.name || "" }} />
          ))}
        </div>
      )}
    </Card>
  );
}

/** Creators to follow. */
export function SuggestedCreators({ limit = 6, className = "", exclude }: { limit?: number; className?: string; exclude?: string[] }) {
  const all = useList<Creator>("creators", (r: Creator[]) => r);
  const rows = all?.filter((c) => !exclude?.includes(c.username)).slice(0, limit);
  if (rows && !rows.length) return null;
  return (
    <Card pad className={className} aria-label="Suggested creators">
      <CardTitle action={{ label: "See all", href: "/creators" }}>Creators to follow</CardTitle>
      {!rows ? (
        <Tiles n={3} />
      ) : (
        <ul className="sg-people">
          {rows.map((c) => (
            <li key={c.id}>
              <Avatar user={c} size={56} />
              <span className="sg-people__text">
                <Link href={"/" + c.username}>
                  {c.name}
                  {c.verification === "APPROVED" && <BadgeCheck size={16} aria-label="Verified creator" />}
                </Link>
                <small>
                  {c.category} · {c.followerCount} follower{c.followerCount === 1 ? "" : "s"}
                </small>
              </span>
              <Button size="sm" href={"/" + c.username} aria-label={"View " + c.name}>
                View
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Communities in the chosen city. */
export function SuggestedCommunities({ limit = 6, className = "" }: { limit?: number; className?: string }) {
  const city = useCity();
  const rows = useList<Comm>(`communities?${city ? `city=${city.slug}&` : ""}limit=${limit}`, (r: { items: Comm[] }) => r.items);
  if (rows && !rows.length) return null;
  return (
    <Card pad className={className} aria-label="Suggested communities">
      <CardTitle action={{ label: "See all", href: "/communities" }}>Communities{city ? ` in ${city.name}` : " to join"}</CardTitle>
      {!rows ? (
        <Tiles n={3} />
      ) : (
        <div className="sg-grid">
          {rows.map((c) => (
            <Link key={c.id} className="sg-comm" href={`/communities/${c.slug}`}>
              <span className="sg-comm__img">
                <RemoteImg src={communityCover(c, isOfficial(c.owner)).src} width={480} height={270} sizes="(max-width: 600px) 100vw, 280px" />
              </span>
              <strong>{c.name}</strong>
              <small>
                {memberText(c.memberCount)}
                {c.city ? ` · ${c.city.name}` : ""}
              </small>
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
