"use client";
import "@/app/detail-pages.css";
import { RemoteImg } from "@/components/remote-img";
import {
  GateButton,
  SignupTeaser,
  useGateReplayed,
} from "@/components/auth-gate";
import { CoverCredit } from "@/components/cover-credit";
import { communityCover, wideCover } from "@/lib/media/covers";
import { Crown, Globe2, Lock, MapPin, UsersRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isOfficial, memberText, showOfficialBadge } from "@/lib/official";
import { thingsToDoHref } from "@/lib/things-to-do";
import type { ModuleProps } from "../router";
import { ChatPanel } from "../soc-chat";
import {
  Empty,
  ErrorBox,
  SaveButton,
  Skeleton,
  label,
  useAction,
  useApi,
} from "../soc-ui";
import { ShareButton } from "@/components/share/share-button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { type Community } from "./types";
import { ReportButton } from "@/components/safety/report-or-block";
import { Discussion } from "./discussion";
import { Members } from "./members";
import { CommunityEvents, NextCommunityEvents } from "./events";

export function CommunityPage({
  slug,
  me,
}: {
  slug: string;
  me: ModuleProps["me"];
}) {
  const askConfirm = useConfirm();
  const {
    data: c,
    error,
    loading,
    reload,
  } = useApi<Community>(`communities/${slug}`);
  const [tab, setTab] = useState("discussion");
  // Honour ?tab= after mount: `window` does not exist during server rendering.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && ["discussion", "events", "members", "about"].includes(t)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from the URL on mount
      setTab(t);
    }
  }, []);
  const act = useAction();
  const [chatId, setChatId] = useState<string | null>(null);
  useGateReplayed(() => reload());
  if (loading) return <Skeleton />;
  if (error || !c)
    return (
      <ErrorBox error={error || "Community not found."} onRetry={reload} />
    );
  const active = c.myStatus === "ACTIVE";
  async function go(path: string) {
    if (await act.run(`communities/${slug}/${path}`)) reload();
  }
  async function openChat() {
    setTab("chat");
    const r = await act.run<{ conversationId: string }>(
      `communities/${slug}/chat`,
    );
    if (r) setChatId(r.conversationId);
  }
  const tabs = [
    "discussion",
    "members",
    "events",
    "about",
    ...(active ? ["chat"] : []),
  ];
  return (
    <div className="soc-page mdp-detail">
      <section className="mdp-head">
        <div className="mdp-cover" aria-hidden="true">
          <RemoteImg
            src={wideCover(communityCover(c, isOfficial(c.owner)).src)}
            fill
            sizes="(max-width: 1180px) 100vw, 1180px"
            preload
          />
          <CoverCredit ai />
        </div>
        <div className="mdp-summary soc-row">
          <div className="soc-grow">
            <span className="mdp-kicker">
              {label(c.category)} · {label(c.kind)}
            </span>
            <h1>
              {c.name}
              {showOfficialBadge(c) && (
                <>
                  {" "}
                  <span className="mdp-badge soc-official-badge">Official</span>
                </>
              )}
            </h1>
            <p className="mdp-muted">
              {c.visibility === "PRIVATE" ? "Private" : "Public"} community ·{" "}
              {memberText(c.memberCount)}
              {active && " · Joined"}
              {c.city ? ` · ${c.city.name}` : ""}
            </p>
          </div>
          <div className="mdp-actions">
            {!me ? (
              <GateButton
                action="join"
                target={c.name}
                payload={{
                  kind: "api",
                  path: `communities/${slug}/join`,
                  body: {},
                }}
                className="mdp-btn mdp-primary"
              >
                {c.visibility === "PRIVATE" ? "Request to join" : "Join"}
              </GateButton>
            ) : !c.myStatus ? (
              <button
                className="mdp-btn mdp-primary"
                disabled={act.busy}
                onClick={() => go("join")}
              >
                {c.visibility === "PRIVATE" ? "Request to join" : "Join"}
              </button>
            ) : c.myStatus === "PENDING" ? (
              <button
                className="mdp-btn"
                disabled={act.busy}
                onClick={() => go("leave")}
              >
                Cancel request
              </button>
            ) : c.myRole !== "OWNER" ? (
              <button
                className="mdp-btn"
                disabled={act.busy}
                onClick={() => go("leave")}
              >
                Leave
              </button>
            ) : (
              <span className="mdp-badge">You own this community</span>
            )}
            <ShareButton
              className="mdp-btn"
              path={`/communities/${slug}`}
              title={c.name}
              text={`Join me in ${c.name} on Meet-Date-Party`}
              label={me ? "Invite friends" : "Share"}
              note={c.visibility === "PRIVATE" ? "This community is private. People with the link can ask to join." : undefined}
            />
            <SaveButton targetType="COMMUNITY" targetId={c.id} name={c.name} />
            {me && c.myRole !== "OWNER" && <ReportButton targetType="COMMUNITY" targetId={c.id} />}
          </div>
        </div>
        <div
          className="mdp-detail-tabs"
          role="tablist"
          aria-label="Community sections"
        >
          {tabs.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => (t === "chat" ? openChat() : setTab(t))}
            >
              {label(t)}
              {t === "members" && c.canManage && (c.pendingCount ?? 0) > 0
                ? ` (${c.pendingCount} pending)`
                : ""}
            </button>
          ))}
        </div>
      </section>
      <ErrorBox error={act.error} />
      <div className={tab === "about" ? "mdp-stack" : "mdp-columns"}>
        <div role="tabpanel" className="mdp-stack">
          {tab === "about" && (
            <section className="mdp-card">
              <h2>About</h2>
              <p className="soc-pre">
                {c.description || "No description yet."}
              </p>
              {isOfficial(c.owner) && (
                <p className="mdp-muted">
                  An official Meet-Date-Party starter community.
                  {c.city && (
                    <>
                      {" "}
                      <Link href={thingsToDoHref(c.city.slug)}>
                        See what&apos;s on in {c.city.name}
                      </Link>{" "}
                      or{" "}
                      <Link href={`/events?city=${c.city.slug}`}>
                        browse events
                      </Link>
                      .
                    </>
                  )}
                </p>
              )}
              <p className="mdp-muted">
                Created by {c.owner.name}.{" "}
                {c.visibility === "PRIVATE"
                  ? "Only members can see posts, members and chat."
                  : "Anyone can see posts. Members can post and chat."}
              </p>
              {c.canManage && c.myRole === "OWNER" && (
                <button
                  className="mdp-btn soc-danger"
                  onClick={async () => {
                    if (
                      (await askConfirm({
                        title: "Delete this community?",
                        message:
                          "Members will lose access. This cannot be undone.",
                        confirmLabel: "Delete community",
                        danger: true,
                      })) &&
                      (await act.run(`communities/${slug}/delete`))
                    )
                      window.location.href = "/communities";
                  }}
                >
                  Delete community
                </button>
              )}
            </section>
          )}
          {tab !== "about" &&
            tab !== "events" &&
            tab !== "chat" &&
            !c.canSee && (
              <Empty art="lock" title="This is a private community">
                Request to join to see the discussion and members.
              </Empty>
            )}
          {tab === "discussion" && c.canSee && (
            <Discussion slug={slug} canPost={active} meId={me?.id} />
          )}
          {tab === "members" && !me && (
            <section className="mdp-card">
              <SignupTeaser
                action="members"
                title={`Sign up to see who's in ${c.name}`}
                count={c.memberCount}
                noun={["member", "members"]}
                cta="Sign up to see the members"
              />
            </section>
          )}
          {tab === "members" && me && c.canSee && (
            <Members
              slug={slug}
              canManage={!!c.canManage}
              isOwner={c.myRole === "OWNER"}
              meId={me.id}
            />
          )}
          {tab === "events" && <CommunityEvents slug={slug} />}
          {tab === "chat" &&
            (chatId ? (
              <ChatPanel conversationId={chatId} />
            ) : act.busy ? (
              <Skeleton rows={2} />
            ) : null)}
        </div>
        {tab !== "about" && (
          <aside className="mdp-stack">
            <section className="mdp-card" aria-labelledby="side-about">
              <h2 id="side-about">About</h2>
              <p className="soc-pre">{c.description || "No description yet."}</p>
              <ul className="soc-facts">
                <li>
                  {c.visibility === "PRIVATE" ? <Lock size={18} aria-hidden="true" /> : <Globe2 size={18} aria-hidden="true" />}
                  {c.visibility === "PRIVATE" ? "Private: only members see posts, members and chat" : "Public: anyone can see posts, members can post and chat"}
                </li>
                <li>
                  <MapPin size={18} aria-hidden="true" /> {c.city ? <Link href={`/cities/${c.city.slug}`}>{c.city.name}</Link> : "Online"}
                </li>
                <li>
                  <UsersRound size={18} aria-hidden="true" /> {memberText(c.memberCount)}
                </li>
                <li>
                  <Crown size={18} aria-hidden="true" /> Created by {c.owner.name}
                </li>
              </ul>
              <button className="mdp-btn" onClick={() => setTab("about")}>
                View community details
              </button>
            </section>
            {tab !== "events" && <NextCommunityEvents slug={slug} onAll={() => setTab("events")} />}
          </aside>
        )}
      </div>
    </div>
  );
}
