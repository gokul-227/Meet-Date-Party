"use client";
import "@/app/detail-pages.css";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import { RemoteImg } from "@/components/remote-img";
import {
  GateButton,
  SignupTeaser,
  useGateReplayed,
} from "@/components/auth-gate";
import { CoverCredit } from "@/components/cover-credit";
import { communityCover, wideCover } from "@/lib/media/covers";
import { CalendarPlus, Crown, Globe2, Lock, MapPin, MessageCircle, UsersRound } from "lucide-react";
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
import { EditCommunity } from "./edit-community";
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
  const [joined, setJoined] = useState(false); // just now, on this page
  const [asked, setAsked] = useState(false);
  const [editing, setEditing] = useState(false);
  useGateReplayed(() => reload());
  if (loading && !c) return <Skeleton />;
  if (error || !c)
    return (
      <ErrorBox error={error || "Community not found."} onRetry={reload} />
    );
  const active = c.myStatus === "ACTIVE";
  async function go(path: string) {
    if (await act.run(`communities/${slug}/${path}`)) reload();
  }
  const showTabs = () => requestAnimationFrame(() => document.getElementById("cmy-tabs")?.scrollIntoView({ block: "start", behavior: "smooth" }));
  async function openChat() {
    setTab("chat");
    showTabs();
    const r = await act.run<{ conversationId: string }>(
      `communities/${slug}/chat`,
    );
    if (r) setChatId(r.conversationId);
  }
  const isPrivate = c.visibility === "PRIVATE";
  const waiting = c.canManage ? (c.pendingCount ?? 0) : 0;
  const tabs = ["discussion", "events", "members", ...(active ? ["chat"] : []), "about"];
  const names: Record<string, string> = { discussion: "Posts", events: "Events", members: "Members", chat: "Chat", about: "About" };
  const invite = (
    <ShareButton
      className="mdp-btn"
      path={`/communities/${slug}`}
      title={c.name}
      text={`Join me in ${c.name} on Meet-Date-Party`}
      label={me ? "Invite friends" : "Share"}
      note={isPrivate ? "This community is private. People with the link can ask to join." : undefined}
    />
  );
  return (
    <div className="soc-page mdp-detail evj goj">
      <header className="mdp-head ev-head evj-hero">
        <div className="mdp-cover" aria-hidden="true">
          <RemoteImg src={wideCover(communityCover(c, isOfficial(c.owner)).src)} fill alt=" " sizes="(max-width: 1180px) 100vw, 1180px" preload />
          <CoverCredit ai />
        </div>
        <nav className="evj-crumbs" aria-label="Breadcrumb">
          <Link href="/communities">‹ Communities</Link>
          {c.city && <Link href={`/cities/${c.city.slug}`}>{c.city.name}</Link>}
        </nav>
        <div className="mdp-event-body">
          <div className="ev-head__title">
            <div>
              <p className="ev-head__when">{label(c.category)}</p>
              <h1>{c.name}</h1>
              <p className="ev-head__place">
                {memberText(c.memberCount)}
                {c.description && ` · ${c.description.length > 110 ? c.description.slice(0, 108).trimEnd() + "…" : c.description}`}
              </p>
              <p className="ev-badges">
                {isPrivate && <span className="mdp-badge">Private</span>}
                {showOfficialBadge(c) && <span className="mdp-badge">Official</span>}
                {active && <span className="mdp-badge">{c.myRole === "OWNER" ? "Your community" : "Joined"}</span>}
              </p>
            </div>
          </div>
          {active && (
            <div className="ev-head__bar">
              <div className="mdp-actions">
                <button className="mdp-btn mdp-primary" disabled={act.busy} onClick={openChat}>
                  <MessageCircle size={20} aria-hidden /> Group chat
                </button>
                <Link className="mdp-btn" href={`/events/new?community=${encodeURIComponent(slug)}`}>
                  <CalendarPlus size={20} aria-hidden /> Plan an event
                </Link>
                {invite}
              </div>
            </div>
          )}
        </div>
      </header>

      {waiting > 0 ? (
        <section className="evj-next goj-next" aria-labelledby="cmy-next">
          <h2 id="cmy-next">{waiting === 1 ? "1 person wants to join" : `${waiting} people want to join`}</h2>
          <div className="mdp-actions">
            <button
              className="mdp-btn mdp-primary"
              onClick={() => {
                setAsked(true);
                setTab("members");
                showTabs();
              }}
            >
              See who
            </button>
          </div>
        </section>
      ) : !active ? (
        <section className="evj-next goj-next" aria-labelledby="cmy-next">
          <h2 id="cmy-next">{c.myStatus === "PENDING" ? "Request sent. An admin decides next." : isPrivate ? "Ask to come in." : "Come in and say hi."}</h2>
          <div className="mdp-actions">
            {!me ? (
              <GateButton action="join" target={c.name} payload={{ kind: "api", path: `communities/${slug}/join`, body: {} }} className="mdp-btn mdp-primary">
                {isPrivate ? "Request to join" : "Join"}
              </GateButton>
            ) : c.myStatus === "PENDING" ? (
              <button className="mdp-btn" disabled={act.busy} onClick={() => go("leave")}>
                Cancel request
              </button>
            ) : (
              <button
                className="mdp-btn mdp-primary"
                disabled={act.busy}
                onClick={async () => {
                  await go("join");
                  if (!isPrivate) setJoined(true);
                }}
              >
                {isPrivate ? "Request to join" : "Join"}
              </button>
            )}
            {invite}
          </div>
        </section>
      ) : joined ? (
        <section className="evj-next goj-next" aria-labelledby="cmy-next">
          <h2 id="cmy-next">You’re in. Say hello.</h2>
          <div className="mdp-actions">
            <button
              className="mdp-btn mdp-primary"
              onClick={() => {
                setJoined(false);
                setTab("discussion");
                requestAnimationFrame(() => document.getElementById("cmy-say")?.focus());
              }}
            >
              Write a first post
            </button>
            <button className="mdp-btn" disabled={act.busy} onClick={openChat}>
              Open group chat
            </button>
          </div>
        </section>
      ) : null}

      <div id="cmy-tabs" className="evj-row" role="tablist" aria-label="Community sections">
        {tabs.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => (t === "chat" ? openChat() : setTab(t))}>
            {names[t]}
            {t === "members" && waiting > 0 ? ` (${waiting} waiting)` : ""}
          </button>
        ))}
      </div>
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
              <div className="goj-foot">
                <SaveButton targetType="COMMUNITY" targetId={c.id} name={c.name} />
                {c.canManage && !editing && (
                  <button className="mdp-btn" onClick={() => setEditing(true)}>
                    Edit community
                  </button>
                )}
                {active && c.myRole !== "OWNER" && (
                  <button className="mdp-btn" disabled={act.busy} onClick={() => go("leave")}>
                    Leave
                  </button>
                )}
                {me && c.myRole !== "OWNER" && <ReportButton targetType="COMMUNITY" targetId={c.id} />}
              </div>
              {editing && (
                <EditCommunity
                  c={c}
                  onDone={(saved) => {
                    setEditing(false);
                    if (saved) reload();
                  }}
                />
              )}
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
                Once you are in, you see the posts and the members.
              </Empty>
            )}
          {tab === "discussion" && c.canSee && (
            <Discussion slug={slug} canPost={active} canManage={!!c.canManage} me={me ? { id: me.id, name: me.name, avatarId: me.avatarId ?? null } : null} />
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
              start={asked ? "PENDING" : "ACTIVE"}
              onChange={reload}
            />
          )}
          {tab === "events" && <CommunityEvents slug={slug} canPlan={active} canManage={!!c.canManage} />}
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
