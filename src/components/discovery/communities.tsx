"use client";
// Communities, groups and professional networking pages.
import { RemoteImg } from "@/components/remote-img";
import { GateButton, SignupTeaser, useGateReplayed } from "@/components/auth-gate";
import { CoverCredit } from "@/components/cover-credit";
import { communityCover } from "@/lib/media/covers";
import Link from "next/link";
import { BriefcaseBusiness, Compass, MessagesSquare, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import {
  COMMUNITY_CATEGORIES,
  PROFESSIONAL_CATEGORIES,
} from "@/lib/discovery/taxonomy";
import { isOfficial, memberText } from "@/lib/official";
import { thingsToDoHref } from "@/lib/things-to-do";
import type { ModuleProps } from "./router";
import { useCity } from "./shell-widgets";
import { ChatPanel } from "./soc-chat";
import { ModuleLayout } from "./soc-nav";
import { PostSocial, SeeMore } from "./soc-post";
import {
  Empty,
  ErrorBox,
  SaveButton,
  SignInPrompt,
  Skeleton,
  type UserCard,
  ago,
  label,
  useAction,
  useApi,
  when,
} from "./soc-ui";
import { useConfirm } from "@/components/ui/confirm-dialog";

type Community = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  kind: string;
  visibility: string;
  memberCount: number;
  city: { slug: string; name: string } | null;
  owner: UserCard;
  myRole?: string | null;
  myStatus?: string | null;
  canSee?: boolean;
  canManage?: boolean;
  pendingCount?: number;
};

export function CommunitiesModule(props: ModuleProps) {
  const [head, a] = props.segments;
  let body: React.ReactNode;
  if (head === "groups") body = <MyGroups me={props.me} />;
  else if (head === "networking") body = <Networking me={props.me} />;
  else if (a === "new") body = <NewCommunity me={props.me} />;
  else if (a) body = <CommunityPage slug={a} me={props.me} />;
  else body = <Discover me={props.me} />;
  return (
    <ModuleLayout
      title="Communities"
      active={"/" + props.segments.slice(0, a === "new" ? 2 : 1).join("/")}
      searchHref="/communities"
      items={[
        { href: "/communities", label: "Discover", icon: <Compass size={20} /> },
        { href: "/groups", label: "Your groups", icon: <UsersRound size={20} /> },
        { href: "/networking", label: "Networking", icon: <BriefcaseBusiness size={20} /> },
        { href: "/chats", label: "Group chats", icon: <MessagesSquare size={20} /> },
      ]}
      create={{ href: "/communities/new", label: "Create new community" }}
      categories={COMMUNITY_CATEGORIES.map((c) => ({
        href: `/communities?category=${c}`,
        label: label(c),
      }))}
    >
      {body}
    </ModuleLayout>
  );
}

function CommunityCard({ c }: { c: Community }) {
  return (
    <Link className="mdp-tile" href={`/communities/${c.slug}`}>
      <div className="mdp-tile-media soc-comm-media" aria-hidden="true">
        <RemoteImg src={communityCover(c, isOfficial(c.owner)).src} width={640} height={360} sizes="(max-width: 600px) 100vw, 360px" />
      </div>
      <div className="mdp-tile-body">
        <span className="mdp-kicker">
          {label(c.category)} · {label(c.kind)}
        </span>
        <strong>{c.name}</strong>
        {isOfficial(c.owner) && <span className="mdp-badge soc-official-badge">Official</span>}
        <span className="mdp-muted">
          {memberText(c.memberCount)}
          {c.city ? ` · ${c.city.name}` : ""} ·{" "}
          {c.visibility === "PRIVATE" ? "Private" : "Public"}
        </span>
        {c.myStatus && (
          <span className="mdp-badge soc-mine-badge">
            {c.myStatus === "PENDING"
              ? "Request pending"
              : label(c.myRole ?? "member")}
          </span>
        )}
      </div>
    </Link>
  );
}

function Discover({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  const [category, setCategory] = useState(""),
    [kind, setKind] = useState(""),
    [search, setSearch] = useState(""),
    [q, setQ] = useState(""),
    [anywhere, setAnywhere] = useState(false);
  // Read ?category= and ?q= after mount: `window` does not exist during server rendering.
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from the URL on mount */
    setCategory(initial.get("category") ?? "");
    setSearch(initial.get("q") ?? "");
    setQ(initial.get("q") ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  const params = new URLSearchParams();
  if (city && !anywhere) params.set("city", city.slug);
  if (category) params.set("category", category);
  if (kind) params.set("kind", kind);
  if (q) params.set("q", q);
  const { data, error, loading, reload } = useApi<{ items: Community[] }>(
    `communities?${params}`,
  );
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <div>
          <span className="mdp-kicker">Communities</span>
          <h1>Find your people{city && !anywhere ? ` in ${city.name}` : ""}</h1>
        </div>
        <div className="soc-row">
          {me && (
            <Link className="mdp-btn" href="/groups">
              My groups
            </Link>
          )}
          <Link className="mdp-btn mdp-primary" href="/communities/new">
            Create community
          </Link>
        </div>
      </header>
      <form
        className="soc-row soc-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(search.trim());
        }}
      >
        <label className="soc-sr" htmlFor="comm-q">
          Search communities
        </label>
        <input
          id="comm-q"
          className="soc-input soc-grow"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search communities"
        />
        <button className="mdp-btn">Search</button>
        <label className="soc-check">
          <input
            type="checkbox"
            checked={anywhere}
            onChange={(e) => setAnywhere(e.target.checked)}
          />{" "}
          All cities
        </label>
      </form>
      <div className="mdp-chips" role="group" aria-label="Category">
        <button
          type="button"
          className="mdp-chip"
          aria-pressed={!category}
          onClick={() => setCategory("")}
        >
          All
        </button>
        {COMMUNITY_CATEGORIES.map((c) => (
          <button
            type="button"
            key={c}
            className="mdp-chip"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
          >
            {label(c)}
          </button>
        ))}
      </div>
      <div className="mdp-chips" role="group" aria-label="Type">
        {["", "GROUP", "COMMUNITY", "PROFESSIONAL"].map((k) => (
          <button
            type="button"
            key={k || "any"}
            className="mdp-chip"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
          >
            {k ? label(k) : "Any type"}
          </button>
        ))}
      </div>
      {loading ? (
        <Skeleton />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <Empty title="No communities match yet">
          {city && !anywhere ? <><Link href={thingsToDoHref(city.slug)}>See what&apos;s on in {city.name}</Link>, or </> : null}
          Communities are created by members.{" "}
          <Link href="/communities/new">Start the first one</Link>
          {!anywhere && city ? " or search all cities." : "."}
        </Empty>
      ) : (
        <div className="mdp-grid">
          {data.items.map((c) => (
            <CommunityCard key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}

function NewCommunity({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  const act = useAction();
  const [f, setF] = useState({
    name: "",
    description: "",
    category: "SOCIAL",
    kind: "GROUP",
    visibility: "PUBLIC",
    local: true,
  });
  if (!me) return <SignInPrompt what="create a community" />;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { local, ...rest } = f;
    const r = await act.run<{ slug: string }>("communities", {
      ...rest,
      citySlug: local && city ? city.slug : null,
    });
    if (r) window.location.href = `/communities/${r.slug}`;
  }
  return (
    <section className="mdp-card soc-narrow">
      <h1>Create a community</h1>
      <form className="mdp-form" onSubmit={submit}>
        <label>
          Name
          <input
            required
            minLength={3}
            maxLength={80}
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </label>
        <label>
          Description
          <textarea
            rows={4}
            maxLength={4000}
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </label>
        <div className="soc-two">
          <label>
            Category
            <select
              value={f.category}
              onChange={(e) => setF({ ...f, category: e.target.value })}
            >
              {COMMUNITY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {label(c)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Type
            <select
              value={f.kind}
              onChange={(e) => setF({ ...f, kind: e.target.value })}
            >
              <option value="GROUP">Group</option>
              <option value="COMMUNITY">Community</option>
              <option value="PROFESSIONAL">Professional network</option>
            </select>
          </label>
        </div>
        <fieldset className="soc-fieldset">
          <legend>Privacy</legend>
          <label className="soc-check">
            <input
              type="radio"
              name="v"
              checked={f.visibility === "PUBLIC"}
              onChange={() => setF({ ...f, visibility: "PUBLIC" })}
            />{" "}
            Public: anyone can see posts and join
          </label>
          <label className="soc-check">
            <input
              type="radio"
              name="v"
              checked={f.visibility === "PRIVATE"}
              onChange={() => setF({ ...f, visibility: "PRIVATE" })}
            />{" "}
            Private: only members see posts; admins approve requests
          </label>
        </fieldset>
        <label className="soc-check">
          <input
            type="checkbox"
            checked={f.local && !!city}
            disabled={!city}
            onChange={(e) => setF({ ...f, local: e.target.checked })}
          />{" "}
          Local to {city?.name ?? "a city (choose one with the city selector)"}
        </label>
        <ErrorBox error={act.error} />
        <button className="mdp-btn mdp-primary" disabled={act.busy}>
          {act.busy ? "Creating…" : "Create community"}
        </button>
      </form>
    </section>
  );
}

function CommunityPage({ slug, me }: { slug: string; me: ModuleProps["me"] }) {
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from the URL on mount
    if (t && ["discussion", "events", "members", "about"].includes(t)) setTab(t);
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
    "events",
    "members",
    "about",
    ...(active ? ["chat"] : []),
  ];
  return (
    <div className="soc-page">
      <section className="mdp-card soc-hero">
        <div className="soc-hero-cover" aria-hidden="true">
          <RemoteImg src={communityCover(c, isOfficial(c.owner)).src} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
          <CoverCredit ai />
        </div>
        <div className="soc-comm-head">
          <div className="soc-comm-cover" aria-hidden="true">
            {c.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="soc-grow">
            <span className="mdp-kicker">
              {label(c.category)} · {label(c.kind)}
            </span>
            <h1>
              {c.name}
              {isOfficial(c.owner) && (
                <>
                  {" "}
                  <span className="mdp-badge soc-official-badge">Official</span>
                </>
              )}
            </h1>
            <p className="mdp-muted">
              {c.visibility === "PRIVATE" ? "Private" : "Public"} community ·{" "}
              {memberText(c.memberCount)}
              {c.city ? ` · ${c.city.name}` : ""}
            </p>
          </div>
          <div className="soc-actions">
            {!me ? (
              <GateButton action="join" target={c.name} payload={{ kind: "api", path: `communities/${slug}/join`, body: {} }} className="mdp-btn mdp-primary">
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
            <SaveButton targetType="COMMUNITY" targetId={c.id} name={c.name} />
          </div>
        </div>
        <div
          className="soc-tabs soc-hero-tabs"
          role="tablist"
          aria-label="Community sections"
        >
          {tabs.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              className="soc-tab"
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
      <div role="tabpanel">
        {tab === "about" && (
          <section className="mdp-card">
            <h2>About</h2>
            <p className="soc-pre">{c.description || "No description yet."}</p>
            {isOfficial(c.owner) && (
              <p className="mdp-muted">
                An official Meet-Date-Party starter community.
                {c.city && (
                  <>
                    {" "}
                    <Link href={thingsToDoHref(c.city.slug)}>See what&apos;s on in {c.city.name}</Link> or{" "}
                    <Link href={`/events?city=${c.city.slug}`}>browse events</Link>.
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
                    (await askConfirm({ title: "Delete this community?", message: "Members will lose access. This cannot be undone.", confirmLabel: "Delete community", danger: true })) &&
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
        {tab !== "about" && tab !== "events" && tab !== "chat" && !c.canSee && (
          <Empty title="This is a private community">
            Request to join to see the discussion and members.
          </Empty>
        )}
        {tab === "discussion" && c.canSee && (
          <Discussion slug={slug} canPost={active} />
        )}
        {tab === "members" && !me && (
          <section className="mdp-card">
            <SignupTeaser action="members" title={`Sign up to see who's in ${c.name}`} count={c.memberCount} noun={["member", "members"]} cta="Sign up to see the members" />
          </section>
        )}
        {tab === "members" && me && c.canSee && (
          <Members
            slug={slug}
            canManage={!!c.canManage}
            isOwner={c.myRole === "OWNER"}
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
    </div>
  );
}

function Discussion({ slug, canPost }: { slug: string; canPost: boolean }) {
  const { data, error, loading, reload } = useApi<{
    items: {
      id: string;
      body: string;
      author: UserCard;
      createdAt: string;
      likeCount: number;
      commentCount: number;
      mine: boolean;
    }[];
  }>(`communities/${slug}/posts`);
  const act = useAction();
  const [text, setText] = useState("");
  return (
    <div>
      {canPost && (
        <form
          className="mdp-card mdp-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act.run(`communities/${slug}/posts`, { body: text })) {
              setText("");
              reload();
            }
          }}
        >
          <label>
            Write something to the community
            <textarea
              rows={3}
              maxLength={5000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <ErrorBox error={act.error} />
          <button
            className="mdp-btn mdp-primary"
            disabled={act.busy || !text.trim()}
          >
            Post
          </button>
        </form>
      )}
      {loading ? (
        <Skeleton />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <Empty title="No posts yet">
          {canPost
            ? "Start the conversation."
            : "Join to start the conversation."}
        </Empty>
      ) : (
        data.items.map((p) => (
          <article key={p.id} className="mdp-card">
            <div className="soc-row">
              <Avatar user={p.author} />
              <div className="soc-grow">
                <strong>{p.author.name}</strong>
                <div className="mdp-muted">{ago(p.createdAt)} ago</div>
              </div>
              {p.mine && (
                <button
                  className="mdp-btn"
                  onClick={async () => {
                    if (
                      await act.run(`communities/${slug}/posts-delete`, {
                        postId: p.id,
                      })
                    )
                      reload();
                  }}
                >
                  Delete
                </button>
              )}
            </div>
            <SeeMore text={p.body} />
            <PostSocial postId={p.id} commentCount={p.commentCount} />
          </article>
        ))
      )}
    </div>
  );
}

/** Reaction picker for a post (one reaction per user; picking another kind changes it). */
export function ReactionBar({ postId }: { postId: string }) {
  const { data, setData } = useApi<{
    counts: Record<string, number>;
    total: number;
    mine: string | null;
  }>(`social/reactions/${postId}`);
  const act = useAction();
  const kinds: [string, string][] = [
    ["LIKE", "👍"],
    ["LOVE", "❤️"],
    ["HAHA", "😆"],
    ["WOW", "😮"],
    ["SAD", "😢"],
    ["ANGRY", "😠"],
  ];
  async function react(kind: string) {
    const r = await act.run<{
      counts: Record<string, number>;
      total: number;
      mine: string | null;
    }>("social/react", { postId, kind: data?.mine === kind ? null : kind });
    if (r) setData(r);
  }
  return (
    <div className="soc-reactions" role="group" aria-label="Reactions">
      {kinds.map(([k, e]) => (
        <button
          key={k}
          type="button"
          className="soc-react"
          aria-pressed={data?.mine === k}
          aria-label={`${label(k)}${data?.counts[k] ? `, ${data.counts[k]}` : ""}`}
          disabled={act.busy}
          onClick={() => react(k)}
        >
          <span aria-hidden="true">{e}</span>
          {data?.counts[k] ? <small>{data.counts[k]}</small> : null}
        </button>
      ))}
      {act.error && <span className="mdp-error">{act.error}</span>}
    </div>
  );
}

function Members({
  slug,
  canManage,
  isOwner,
}: {
  slug: string;
  canManage: boolean;
  isOwner: boolean;
}) {
  const [status, setStatus] = useState("ACTIVE");
  const { data, error, loading, reload } = useApi<{
    items: { user: UserCard; headline: string; role: string; status: string }[];
  }>(
    `communities/${slug}/members${status === "ACTIVE" ? "" : `?status=${status}`}`,
  );
  const act = useAction();
  async function manage(userId: string, action: string) {
    if (await act.run(`communities/${slug}/members`, { userId, action }))
      reload();
  }
  return (
    <section className="mdp-card">
      {canManage && (
        <div className="mdp-chips" role="group" aria-label="Member list">
          {["ACTIVE", "PENDING", "BANNED"].map((s) => (
            <button
              key={s}
              type="button"
              className="mdp-chip"
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
            >
              {s === "ACTIVE"
                ? "Members"
                : s === "PENDING"
                  ? "Requests"
                  : "Banned"}
            </button>
          ))}
        </div>
      )}
      <ErrorBox error={act.error} />
      {loading ? (
        <Skeleton rows={2} />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <p className="mdp-muted">Nobody here.</p>
      ) : (
        data.items.map((m) => (
          <div key={m.user.id} className="soc-row soc-line">
            <Avatar user={m.user} />
            <div className="soc-grow">
              <strong>{m.user.name}</strong>{" "}
              {m.role !== "MEMBER" && (
                <span className="mdp-badge">{label(m.role)}</span>
              )}
              {m.headline && <div className="mdp-muted">{m.headline}</div>}
            </div>
            {canManage && m.role !== "OWNER" && (
              <div className="soc-row">
                {m.status === "PENDING" && (
                  <>
                    <button
                      className="mdp-btn mdp-primary"
                      disabled={act.busy}
                      onClick={() => manage(m.user.id, "approve")}
                    >
                      Approve
                    </button>
                    <button
                      className="mdp-btn"
                      disabled={act.busy}
                      onClick={() => manage(m.user.id, "reject")}
                    >
                      Reject
                    </button>
                  </>
                )}
                {m.status === "ACTIVE" && (
                  <>
                    {isOwner && (
                      <button
                        className="mdp-btn"
                        disabled={act.busy}
                        onClick={() =>
                          manage(
                            m.user.id,
                            m.role === "ADMIN" ? "demote" : "promote",
                          )
                        }
                      >
                        {m.role === "ADMIN" ? "Remove admin" : "Make admin"}
                      </button>
                    )}
                    <button
                      className="mdp-btn"
                      disabled={act.busy}
                      onClick={() => manage(m.user.id, "remove")}
                    >
                      Remove
                    </button>
                    <button
                      className="mdp-btn soc-danger"
                      disabled={act.busy}
                      onClick={() => manage(m.user.id, "ban")}
                    >
                      Ban
                    </button>
                  </>
                )}
                {m.status === "BANNED" && (
                  <button
                    className="mdp-btn"
                    disabled={act.busy}
                    onClick={() => manage(m.user.id, "unban")}
                  >
                    Unban
                  </button>
                )}
              </div>
            )}
          </div>
        ))
      )}
    </section>
  );
}

type EventLite = {
  id: string;
  slug: string;
  title: string;
  startsAt: string;
  venueName?: string;
  city?: { name: string };
};
function EventList({ items }: { items: EventLite[] }) {
  return (
    <div className="mdp-grid">
      {items.map((e) => (
        <Link key={e.id} className="mdp-tile" href={`/events/${e.slug}`}>
          <div className="mdp-tile-body">
            <span className="mdp-kicker">{when(e.startsAt)}</span>
            <strong>{e.title}</strong>
            <span className="mdp-muted">
              {[e.venueName, e.city?.name].filter(Boolean).join(" · ")}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
function CommunityEvents({ slug }: { slug: string }) {
  const { data, error, loading, reload } = useApi<{ items: EventLite[] }>(
    `communities/${slug}/events`,
  );
  if (loading) return <Skeleton rows={2} />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data?.items.length)
    return (
      <Empty title="No upcoming events">
        Organizers can link events to this community when they create them.
      </Empty>
    );
  return <EventList items={data.items} />;
}

function MyGroups({ me }: { me: ModuleProps["me"] }) {
  const { data, error, loading, reload } = useApi<{ items: Community[] }>(
    me ? "communities/mine" : null,
  );
  if (!me) return <SignInPrompt what="see your groups" />;
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <h1>My groups</h1>
        <div className="soc-row">
          <Link className="mdp-btn" href="/communities">
            Discover
          </Link>
          <Link className="mdp-btn mdp-primary" href="/communities/new">
            Create
          </Link>
        </div>
      </header>
      {loading ? (
        <Skeleton />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <Empty title="You haven't joined any groups yet">
          <Link href="/communities">Discover communities</Link> in your city.
        </Empty>
      ) : (
        <div className="mdp-grid">
          {data.items.map((c) => (
            <CommunityCard key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}

function Networking({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  const [f, setF] = useState({
    profession: "",
    company: "",
    interest: "",
    local: true,
  });
  const [applied, setApplied] = useState(f);
  const [evCat, setEvCat] = useState<string>("networking");
  const p = new URLSearchParams();
  if (applied.profession) p.set("profession", applied.profession);
  if (applied.company) p.set("company", applied.company);
  if (applied.interest) p.set("interest", applied.interest);
  if (applied.local && city) p.set("city", city.slug);
  const people = useApi<{
    items: {
      user: UserCard;
      headline: string;
      profession: string;
      company: string;
      city: { name: string } | null;
      interests: string[];
    }[];
  }>(me ? `social/people?${p}` : null);
  const comms = useApi<{ items: Community[] }>(
    `communities?kind=PROFESSIONAL${city ? `&city=${city.slug}` : ""}`,
  );
  const events = useApi<{ items?: EventLite[] } | EventLite[]>(
    `events?category=${evCat}${city ? `&city=${city.slug}` : ""}`,
  );
  const evItems = Array.isArray(events.data)
    ? events.data
    : (events.data?.items ?? []);
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <div>
          <span className="mdp-kicker">Networking</span>
          <h1>Meet professionals{city ? ` in ${city.name}` : ""}</h1>
          <p className="mdp-muted">
            Only people who chose “List me in the networking directory” appear
            here.
          </p>
        </div>
        <Link className="mdp-btn" href="/go-together/settings">
          My professional profile
        </Link>
      </header>
      <section aria-labelledby="dir-h">
        <h2 id="dir-h">Directory</h2>
        {!me ? (
          <SignInPrompt what="browse the professional directory" />
        ) : (
          <>
            <form
              className="soc-row soc-search"
              onSubmit={(e) => {
                e.preventDefault();
                setApplied(f);
              }}
            >
              {(["profession", "company", "interest"] as const).map((k) => (
                <label key={k} className="soc-inline">
                  <span className="soc-sr">{label(k)}</span>
                  <input
                    className="soc-input"
                    placeholder={label(k)}
                    value={f[k]}
                    onChange={(e) => setF({ ...f, [k]: e.target.value })}
                  />
                </label>
              ))}
              <label className="soc-check">
                <input
                  type="checkbox"
                  checked={f.local}
                  onChange={(e) => setF({ ...f, local: e.target.checked })}
                />{" "}
                {city ? city.name : "My city"} only
              </label>
              <button className="mdp-btn mdp-primary">Filter</button>
            </form>
            {people.loading ? (
              <Skeleton rows={2} />
            ) : people.error ? (
              <ErrorBox error={people.error} onRetry={people.reload} />
            ) : !people.data?.items.length ? (
              <Empty title="No one matches yet">
                People appear after opting in from their profile settings.
              </Empty>
            ) : (
              <div className="mdp-grid">
                {people.data.items.map((x) => (
                  <article key={x.user.id} className="mdp-card soc-person">
                    <div className="soc-row">
                      <Avatar user={x.user} />
                      <div>
                        <strong>{x.user.name}</strong>
                        <div className="mdp-muted">
                          {x.headline ||
                            [x.profession, x.company]
                              .filter(Boolean)
                              .join(" at ")}
                        </div>
                      </div>
                    </div>
                    <div className="mdp-muted soc-small">
                      {[x.profession, x.company, x.city?.name]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    {x.interests.length > 0 && (
                      <div className="mdp-chips">
                        {x.interests.map((i) => (
                          <span key={i} className="mdp-badge">
                            {i}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>
      <section aria-labelledby="pc-h" className="soc-section">
        <h2 id="pc-h">Professional communities</h2>
        {comms.loading ? (
          <Skeleton rows={1} />
        ) : !comms.data?.items.length ? (
          <Empty title="No professional communities yet">
            <Link href="/communities/new">Create one</Link> and choose
            “Professional network”.
          </Empty>
        ) : (
          <div className="mdp-grid">
            {comms.data.items.map((c) => (
              <CommunityCard key={c.id} c={c} />
            ))}
          </div>
        )}
      </section>
      <section aria-labelledby="pe-h" className="soc-section">
        <h2 id="pe-h">Professional events</h2>
        <div className="mdp-chips" role="group" aria-label="Event category">
          {PROFESSIONAL_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className="mdp-chip"
              aria-pressed={evCat === c}
              onClick={() => setEvCat(c)}
            >
              {label(c)}
            </button>
          ))}
        </div>
        {events.loading ? (
          <Skeleton rows={1} />
        ) : events.error ? (
          <ErrorBox error={events.error} onRetry={events.reload} />
        ) : !evItems.length ? (
          <Empty title="No upcoming events in this category">
            Events arrive from organizer submissions and approved data imports.
          </Empty>
        ) : (
          <EventList items={evItems} />
        )}
      </section>
    </div>
  );
}
