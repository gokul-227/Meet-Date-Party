"use client";
/* Profile covers are authenticated no-store media; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import { useRequireAuth } from "@/components/auth-gate";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Briefcase,
  Globe,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Star,
  UserCheck,
  UserPlus,
} from "lucide-react";
import type { Account, Act, Creator } from "@/lib/types";
import {
  Avatar,
  Button,
  Card,
  CardTitle,
  EmptyState,
  Tabs,
  useConfirm,
} from "../ui";
import { CoverCredit } from "../cover-credit";
import { creatorCoverPath, wideCover } from "@/lib/media/covers";
import { EventCard, Loading, ErrorBox, useApi, type EventCardT } from "../discovery/ev-common";
import { CreatorExtras } from "../discovery/creator-extras";
import "./pages.css";
import "@/app/detail-pages.css";

const price = (c: Creator) =>
  c.monthlyPriceCents
    ? "€" + (c.monthlyPriceCents / 100).toFixed(2) + "/mo"
    : "Free";

/** Upcoming public events in the communities this creator runs. */
function CreatorEvents({ creator }: { creator: Creator }) {
  const { data, error, loading, reload } = useApi<{ items: EventCardT[] }>(`events?limit=24&communityOwner=${encodeURIComponent(creator.username)}`);
  if (loading && !data) return <Loading label="Loading events" />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data?.items.length)
    return (
      <Card className="mdp-card">
        <EmptyState art="calendar" title="No upcoming events" action={{ label: "Browse events", href: "/events" }}>
          Events from communities {creator.name} runs show up here.
        </EmptyState>
      </Card>
    );
  return (
    <div className="mdp-grid">
      {data.items.map((e) => (
        <EventCard key={e.id} e={e} />
      ))}
    </div>
  );
}

/**
 * /:username, /:username/posts, /:username/media. Cover, overlapping avatar, name, stats and actions,
 * then tabs; Posts and Photos are routes (the feed is passed in as children), About and Events are local views.
 */
export function ProfilePage({
  creator,
  me,
  route,
  busy,
  act,
  children,
}: {
  creator: Creator;
  me: Account | null;
  route: string;
  busy: boolean;
  act: Act;
  children: ReactNode;
}) {
  const router = useRouter();
  const base = "/" + creator.username;
  const routed = route.endsWith("/media") ? "photos" : "posts";
  const [view, setView] = useState(routed);
  const self = creator.id === me?.id;
  const gate = useRequireAuth();
  const confirm = useConfirm();
  const subscribe = async () => {
    if (!me) return gate({ action: "subscribe", target: `to ${creator.name}` });
    const free = !creator.monthlyPriceCents;
    if (!free && creator.paymentsOpen === false) {
      const follow = await confirm({
        title: "Paid subscriptions are not open yet",
        message: `${creator.name} plans to charge ${price(creator)}. ${creator.following ? "You already follow them, so you see their public posts." : "Follow them for free to see their public posts."}`,
        confirmLabel: creator.following ? "OK" : `Follow ${creator.name}`,
        cancelLabel: creator.following ? "Close" : "Not now",
      });
      if (follow && !creator.following) await act("follow", { creatorId: creator.id });
      return;
    }
    if (
      !(await confirm({
        title: `Subscribe to ${creator.name}?`,
        message: free
          ? "This subscription is free. You can cancel any time from Subscriptions."
          : `${price(creator)}. This is a test subscription: no card is charged and no money moves. You can cancel any time from Subscriptions.`,
        confirmLabel: "Start subscription",
      }))
    )
      return;
    const t = await act("subscriptions/checkout", {
      creatorId: creator.id,
      idempotencyKey: crypto.randomUUID(),
    });
    if (t)
      await act("subscriptions/confirm", { transactionId: t.transactionId });
  };
  const message = async () => {
    if (!me)
      return gate({
        action: "message",
        title: `Sign up to message ${creator.name}`,
      });
    const c = await act("conversations", { recipientId: creator.id });
    if (c?.id) router.push("/messages?conversation=" + c.id);
  };
  const about = (
    <ul className="pg-intro__facts">
      <li>
        <Briefcase size={20} aria-hidden="true" />
        <span>
          Creates <b>{creator.category}</b>
        </span>
      </li>
      {creator.location && (
        <li>
          <MapPin size={20} aria-hidden="true" />
          <span>
            Lives in <b>{creator.location}</b>
          </span>
        </li>
      )}
      {creator.website && (
        <li>
          <Globe size={20} aria-hidden="true" />
          <a
            href={creator.website}
            target="_blank"
            rel="noopener noreferrer nofollow"
          >
            {creator.website.replace(/^https?:\/\//, "")}
          </a>
        </li>
      )}
      <li>
        <Star size={20} aria-hidden="true" />
        <span>
          {creator.sandboxCheckout ? <>Subscription <b>{price(creator)}</b></> : "Free during launch"}
        </span>
      </li>
    </ul>
  );
  return (
    <div className="mdp-detail mdp-stack">
      <header className="mdp-head">
        <div className="mdp-cover">
          {creator.coverId ? (
            <img alt="" src={"/api/media/" + creator.coverId} />
          ) : (
            <>
              <img alt="" src={wideCover(creatorCoverPath(creator))} />
              <CoverCredit ai />
            </>
          )}
        </div>
        <div className="mdp-identity">
          <Avatar user={creator} size={128} />
          <div className="pg-cover__who">
            <h1>
              {creator.name}
              {creator.verification === "APPROVED" && (
                <BadgeCheck size={22} aria-label="Verified creator" />
              )}
            </h1>
            <p className="pg-cover__handle">@{creator.username}</p>
            <p className="pg-cover__stats">
              <b>{creator.followerCount}</b> {creator.followerCount === 1 ? "follower" : "followers"}{" "}
              <span aria-hidden="true">·</span> <b>{creator.postCount}</b> {creator.postCount === 1 ? "post" : "posts"}
            </p>
          </div>
          {!self && (
            <div className="mdp-actions">
              <Button
                variant={creator.following ? "secondary" : "primary"}
                icon={
                  creator.following ? (
                    <UserCheck size={18} />
                  ) : (
                    <UserPlus size={18} />
                  )
                }
                disabled={busy}
                aria-pressed={creator.following}
                onClick={() =>
                  me
                    ? act("follow", { creatorId: creator.id })
                    : gate({
                        action: "follow",
                        target: creator.name,
                        payload: {
                          kind: "api",
                          path: "follow",
                          body: { creatorId: creator.id, following: true },
                        },
                      })
                }
              >
                {creator.following ? "Following" : "Follow"}
              </Button>
              <Button
                variant="secondary"
                icon={<MessageCircle size={18} />}
                disabled={busy}
                onClick={message}
              >
                Message
              </Button>
              {creator.subscribed ? (
                <Button
                  variant="soft"
                  icon={<Star size={18} />}
                  href="/subscriptions"
                >
                  Subscribed
                </Button>
              ) : creator.sandboxCheckout && (
                <Button
                  variant="soft"
                  icon={<Star size={18} />}
                  disabled={busy}
                  onClick={subscribe}
                >
                  Subscribe · {price(creator)}
                </Button>
              )}
            </div>
          )}
          {self && (
            <div className="mdp-actions">
              <Button variant="secondary" href="/creator/settings">
                Edit profile
              </Button>
              <Button variant="primary" href="/creator/posts/new">
                Create post
              </Button>
            </div>
          )}
        </div>
        <div className="mdp-profile-tabs">
          <Tabs
            label="Profile sections"
            value={view}
            onChange={(v) => {
              setView(v);
              if (v === "posts" && routed !== "posts") router.push(base);
              if (v === "photos" && routed !== "photos")
                router.push(base + "/media");
            }}
            items={[
              { id: "posts", label: "Posts" },
              { id: "about", label: "About" },
              { id: "photos", label: "Photos" },
              { id: "events", label: "Events" },
            ]}
          />
        </div>
      </header>
      <section className="profile-overview" aria-label={`${creator.name}'s profile overview`}>
        <div><span className="profile-overview-icon profile-overview-blue" aria-hidden="true"><UserPlus size={19} /></span><span><b>{creator.followerCount}</b><small>Followers</small></span></div>
        <div><span className="profile-overview-icon profile-overview-purple" aria-hidden="true"><ImageIcon size={19} /></span><span><b>{creator.postCount}</b><small>Posts shared</small></span></div>
        <div><span className="profile-overview-icon profile-overview-green" aria-hidden="true"><Briefcase size={19} /></span><span><b>{creator.category}</b><small>Creator category</small></span></div>
      </section>
      {view === "about" ? (
        <Card pad className="mdp-card mdp-stack">
          <CardTitle>About</CardTitle>
          {creator.bio && <p className="pg-intro__bio">{creator.bio}</p>}
          {about}
        </Card>
      ) : view === "events" ? (
        <CreatorEvents creator={creator} />
      ) : (
        <div className="mdp-columns mdp-left">
          <aside className="mdp-stack mdp-profile-side">
            <Card pad className="mdp-card">
              <CardTitle>Intro</CardTitle>
              {creator.bio && <p className="pg-intro__bio">{creator.bio}</p>}
              {about}
            </Card>
            <div className="mdp-profile-extras">
              <CreatorExtras username={creator.username} />
            </div>
          </aside>
          <div className="mdp-stack">
            {view === "photos" && (
              <Card pad className="pg-feed-label">
                <ImageIcon size={18} aria-hidden="true" /> Posts with photos and
                videos
                <Link href={base}>All posts</Link>
              </Card>
            )}
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
