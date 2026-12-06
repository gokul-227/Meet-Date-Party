"use client";
import React, {
  useState,
  useEffect,
  createContext,
  useContext,
  useCallback,
  useRef,
} from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useNavigate,
  useParams,
  useLocation,
  Navigate,
} from "react-router-dom";
import {
  Heart,
  MessageCircle,
  Bell,
  Shield,
  Star,
  LogOut,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  ArrowRight,
  MapPin,
  Sparkles,
  Send,
  Camera,
} from "lucide-react";
import { api, post, patch, remove, type Profile } from "./api";
import {
  IntentionPill,
  ProfileExtras,
  IdentityFields,
  IntentionField,
  PromptsEditor,
  IntentPreferences,
  MessageFirstSetting,
  MatchStatus,
  VerificationPanel,
  SafetyTips,
  DatePlans,
  VerificationReview,
  REPORT_CATEGORIES,
} from "./phase9";

import { SocialShell, type SocialUser } from "../social-shell";
import { SwipeDeck, type SwipeKind } from "./swipe-deck";
import { ProfileCardSkeleton } from "./skeleton";
import { ListSkeleton } from "@/components/ui";
import { ConfirmDialog, useConfirm } from "@/components/ui/confirm-dialog";
import { useRouter as useNextRouter } from "next/navigation";
const SocialContext = createContext<SocialUser | null>(null);
type Context = {
  me: Profile | null;
  reload: () => Promise<void>;
  revision: number;
  socket: React.RefObject<WebSocket | null>;
  typing: string;
};
const C = createContext<Context>(null!);
const useApp = () => useContext(C);
function App() {
  const [me, setMe] = useState<Profile | null>(null),
    [ready, setReady] = useState(false),
    [revision, setRev] = useState(0),
    [typing, setTyping] = useState("");
  const socket = useRef<WebSocket | null>(null);
  const reload = useCallback(async () => {
    try {
      setMe(await api("/profile/me"));
    } catch {
      setMe(null);
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const meId = me?.id;
  useEffect(() => {
    if (!meId) return;
    let stopped = false,
      timer: ReturnType<typeof setTimeout>,
      typingTimer: ReturnType<typeof setTimeout>;
    function connect() {
      if (stopped) return;
      const ws = new WebSocket(
        `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/dating/v1/ws`,
      );
      socket.current = ws;
      ws.onmessage = (e) => {
        let d: any;
        try {
          d = JSON.parse(e.data);
        } catch {
          return;
        }
        if (d?.type === "typing") {
          setTyping(d.conversationId);
          clearTimeout(typingTimer);
          typingTimer = setTimeout(() => setTyping(""), 3000);
        } else setRev((x) => x + 1);
      };
      ws.onclose = () => {
        timer = setTimeout(connect, 2500);
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(typingTimer);
      socket.current?.close();
    };
  }, [meId]);
  if (!ready)
    return (
      <div className="loading">
        <ProfileCardSkeleton label="Loading your dating profile" />
      </div>
    );
  return (
    <C.Provider value={{ me, reload, revision, socket, typing }}>
      <Routes>
        <Route
          path="/"
          element={
            me ? (
              <Navigate to={me.complete ? "/discover" : "/onboarding"} />
            ) : (
              <SharedAccountRedirect />
            )
          }
        />
        <Route path="/login" element={<SharedAccountRedirect />} />
        <Route path="/signup" element={<SharedAccountRedirect signup />} />
        <Route path="/forgot" element={<SharedAccountRedirect />} />
        <Route path="/verify" element={<SharedAccountRedirect />} />
        <Route path="/reset" element={<SharedAccountRedirect />} />
        <Route path="/*" element={me ? <Shell /> : <SharedAccountRedirect />} />
      </Routes>
    </C.Provider>
  );
}
function ErrorNote({ error }: { error: string }) {
  return error ? (
    <div className="error" role="alert">
      {error}
    </div>
  ) : null;
}
function Shell() {
  const nextRouter = useNextRouter();
  const social = useContext(SocialContext),
    { me, reload } = useApp(),
    loc = useLocation();
  return (
    <SocialShell user={social} activeRoute={"/dating" + loc.pathname}>
      <div className="dating-app">
        <nav className="dating-section-nav" aria-label="Dating navigation">
          {[
            ["/discover", "Discover"],
            ["/likes", "Likes"],
            ["/matches", "Matches"],
            ["/messages", "Messages"],
            ["/profile", "Your profile"],
            ["/preferences", "Preferences"],
            ["/notifications", "Notifications"],
            ["/plans", "Membership"],
            ["/safety", "Safety"],
          ].map(([url, label]) => (
            <NavLink key={url} to={url}>
              {label}
            </NavLink>
          ))}
        </nav>
        {!me?.email_verified && (
          <div className="banner">
            Verify your shared account email in{" "}
            <a href="/settings">account settings</a> before completing your
            dating profile.
          </div>
        )}
        {!me?.complete && !loc.pathname.startsWith("/onboarding") && (
          <div className="banner">
            <Link to="/onboarding">
              Finish your dating profile to join discovery
            </Link>
          </div>
        )}
        <Routes>
          <Route path="discover" element={<Discover />} />
          <Route path="people/:id" element={<Person />} />
          <Route path="likes" element={<Likes />} />
          <Route path="matches" element={<Connections />} />
          <Route path="messages" element={<Connections messages />} />
          <Route path="messages/:id" element={<Chat />} />
          <Route path="profile" element={<OwnProfile />} />
          <Route path="profile/edit" element={<ProfileEditor />} />
          <Route path="onboarding" element={<ProfileEditor onboarding />} />
          <Route path="preferences" element={<Preferences />} />
          <Route
            path="settings"
            element={
              <SettingsPage
                onLogout={async () => {
                  await fetch("/api/auth/logout", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: "{}",
                  });
                  await reload();
                  nextRouter.push("/login");
                }}
              />
            }
          />
          <Route path="notifications" element={<Notifications />} />
          <Route path="plans" element={<Plans />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="safety" element={<Safety />} />
          <Route path="account" element={<Account />} />
          <Route path="admin" element={<Admin />} />
          <Route
            path="*"
            element={
              <Empty
                title="This page wandered off."
                text="Let's find your way back."
                link="/discover"
              />
            }
          />
        </Routes>
      </div>
    </SocialShell>
  );
}
function Heading({
  over = "A NEW POSSIBILITY",
  title,
  sub,
  children,
}: {
  over?: string;
  title: string;
  sub?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{over}</span>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  );
}
function Empty({
  title,
  text,
  link,
}: {
  title: string;
  text: string;
  link?: string;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Heart />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {link && (
        <Link className="button" to={link}>
          Keep exploring <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}
/**
 * Loads `url` (skipped when null). `loading` is true until the first response
 * for the current url; `error` is cleared on success. CODE-004.
 */
function useLoad<T = any>(url: string | null) {
  const { revision } = useApp();
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(url !== null);
  const reload = useCallback(async () => {
    if (url === null) return;
    setLoading(true);
    try {
      setData(await api(url));
      setError("");
    } catch (e: any) {
      setError(e.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    void reload();
  }, [reload, revision]);
  return { data, error, loading: loading && data === null, reload };
}
/** Error with a retry button for failed loads. CODE-004. */
function LoadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return error ? (
    <div className="error" role="alert">
      {error}{" "}
      <button type="button" className="text-button" onClick={onRetry}>
        Try again
      </button>
    </div>
  ) : null;
}
function Photo({ p, index = 0 }: { p: Profile; index?: number }) {
  return p.photos?.[index] ? (
    <img
      src={p.photos[index].url}
      alt={`${p.name}, profile photo ${index + 1}`}
    />
  ) : (
    <div className={"synthetic-art art-" + (p.name?.charCodeAt(0) % 4 || 0)}>
      <div className="sun" />
      <div className="head" />
      <div className="body" />
      <span>PAIRLY · {p.name?.toUpperCase()}</span>
    </div>
  );
}
function ProfileCard({
  p,
  detail = false,
  onReact,
}: {
  p: Profile;
  detail?: boolean;
  onReact?: (
    target: { kind: "prompt" | "photo"; ref: string },
    comment?: string,
  ) => Promise<void>;
}) {
  const [image, setImage] = useState(0);
  return (
    <div className="profile-card">
      <div className="photo-frame">
        <Photo p={p} index={image} />
        <div className="photo-bars">
          {Array.from({ length: Math.max(p.photos.length, 1) }, (_, i) => (
            <span key={i} className={i === image ? "current" : ""} />
          ))}
        </div>
        {p.photos.length > 1 && (
          <div className="photo-controls">
            <button
              aria-label="Previous photo"
              onClick={() =>
                setImage((image - 1 + p.photos.length) % p.photos.length)
              }
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next photo"
              onClick={() => setImage((image + 1) % p.photos.length)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
        <div className="photo-label">
          <IntentionPill value={p.intention} />
          <h2>
            {p.name} <span>{p.age}</span>
            {p.verified && <Check className="verified" size={23} />}
          </h2>
          <p>
            <MapPin size={15} />
            {p.city}
            {p.distance != null ? ` · about ${p.distance} km away` : ""}
          </p>
        </div>
      </div>
      <div className="card-bio">
        <p>{p.bio}</p>
        <div className="chips">
          {p.interests.map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
        <ProfileExtras p={p} onReact={onReact} />
        {detail && (
          <>
            <div className="attributes">
              {Object.entries(p.attributes || {}).map(([k, v]) => (
                <p key={k}>
                  <strong>{k}</strong>
                  <span>{v}</span>
                </p>
              ))}
            </div>
            <Link to={"/safety?user=" + p.id}>Safety & reporting</Link>
          </>
        )}
      </div>
    </div>
  );
}
function Discover() {
  const { data, error, reload } = useLoad<{ items: Profile[] }>("/discovery");
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [match, setMatch] = useState<any>(null),
    [rewound, setRewound] = useState<Profile | null>(null),
    [lastPass, setLastPass] = useState(false);
  const items = data?.items || [];
  const queue = rewound
    ? [rewound, ...items.filter((x) => x.id !== rewound.id)]
    : items;
  async function act(kind: SwipeKind, p: Profile, extra: unknown = {}) {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const d = await post(`/discovery/${p.id}/${kind}`, extra);
      if (d.matched) setMatch(d);
      setLastPass(kind === "pass");
      if (rewound?.id === p.id) setRewound(null);
      await reload();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function rewind() {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const d = await post("/discovery/rewind");
      setLastPass(false);
      if (d.profile) setRewound(d.profile);
      await reload();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        title="Someone worth a hello."
        sub="A world of people. A connection that's yours."
      >
        <Link className="outline button" to="/preferences">
          <SlidersHorizontal size={17} />
          Preferences
        </Link>
      </Heading>
      <div className="discovery-layout">
        <section className="discovery-stage">
          <div className="stage-caption">
            <span>
              <i /> Discover your kind of person
            </span>
            <Shield size={16} />
          </div>
          <ErrorNote error={err} />
          <LoadError error={error} onRetry={reload} />
          {!data && !error ? (
            <ProfileCardSkeleton label="Finding connections" />
          ) : queue.length ? (
            <>
              <Link
                className="card-link"
                to={"/people/" + queue[0].id}
                aria-label={"View " + queue[0].name + " profile"}
              >
                View full profile <ArrowRight size={14} />
              </Link>
              <SwipeDeck
                profiles={queue}
                busy={busy}
                canRewind={lastPass}
                keyboardEnabled={!match}
                onAction={(kind, p) => act(kind, p)}
                onRewind={rewind}
                renderCard={(p) => (
                  <ProfileCard
                    p={p}
                    onReact={(target, comment) =>
                      act("like", p, {
                        target,
                        ...(comment ? { comment } : {}),
                      })
                    }
                  />
                )}
              />
              <p className="action-hint">
                Take your time. The right connection is worth it.
              </p>
            </>
          ) : (
            <>
              <Empty
                title="You're all caught up."
                text="Try widening your preferences, or come back for new faces."
                link="/preferences"
              />
              {lastPass && (
                <button className="text-button" onClick={rewind} disabled={busy}>
                  Rewind your last pass
                </button>
              )}
            </>
          )}
        </section>
        <aside className="discovery-aside">
          <div className="editorial">
            <span className="eyebrow">MAKE IT MEANINGFUL</span>
            <span className="editorial-star" aria-hidden="true">
              ✳
            </span>
            <h2>
              It starts with
              <br />
              being <em>you.</em>
            </h2>
            <p>
              The best connections happen when you show up as yourself. A little
              honesty goes a long way.
            </p>
            <Link to="/profile/edit">
              Let your profile shine <ArrowRight size={16} />
            </Link>
          </div>
          <div className="safety-tip">
            <Shield size={20} />
            <div>
              <strong>Your comfort comes first</strong>
              <p>You&apos;re always in control of who you connect with.</p>
              <Link to="/safety">Visit the safety center</Link>
            </div>
          </div>
          <p className="aside-footer">
            A little spark can change everything. ♡
          </p>
        </aside>
      </div>
      {match && (
        <MatchModal match={match} onClose={() => setMatch(null)} />
      )}
    </>
  );
}
function MatchModal({ match, onClose }: { match: any; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("a,button")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>("a,button");
        const first = f[0],
          last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-modal-title"
        className="match-modal"
      >
        <Sparkles size={45} aria-hidden="true" />
        <span className="eyebrow">THE FEELING IS MUTUAL</span>
        <h2 id="match-modal-title">It&apos;s a connection.</h2>
        <p>A little hello could be the start of something wonderful.</p>
        <Link className="button" to={"/messages/" + match.conversationId}>
          Say hello <MessageCircle size={17} />
        </Link>
        <button className="text-button" onClick={onClose}>
          Keep discovering
        </button>
      </div>
    </div>
  );
}
function Person() {
  const { id } = useParams();
  const { data, error, loading, reload } = useLoad<Profile>("/discovery/" + id);
  return (
    <>
      <Heading title="A little more about them." />
      <LoadError error={error} onRetry={reload} />
      {loading && !error && (
        <div className="narrow">
          <ProfileCardSkeleton label="Loading profile" />
        </div>
      )}
      {data && (
        <div className="narrow">
          <ProfileCard p={data} detail />
          <Link className="button outline" to="/discover">
            Back to discovery
          </Link>
        </div>
      )}
    </>
  );
}
function Likes() {
  const [tab, setTab] = useState("received"),
    [offset, setOffset] = useState(0);
  const { data, error, reload } = useLoad("/likes/" + tab + "?offset=" + offset);
  return (
    <>
      <Heading
        title="A little mutual interest."
        sub="Every connection begins with a spark."
      />
      <div className="tabs">
        {["received", "sent"].map((t) => (
          <button
            className={tab === t ? "selected" : ""}
            key={t}
            onClick={() => {
              setTab(t);
              setOffset(0);
            }}
          >
            {t === "received" ? "Likes you" : "Your likes"}
          </button>
        ))}
      </div>
      <LoadError error={error} onRetry={reload} />
      {!data && !error ? (
        <div className="profile-grid">
          <ProfileCardSkeleton label="Loading likes" />
          <ProfileCardSkeleton label="Loading likes" />
        </div>
      ) : data?.gated ? (
        <div className="paywall">
          <Heart size={35} />
          <h2>
            {data.count
              ? `${data.count} people liked your profile`
              : "See who feels a spark"}
          </h2>
          <p>Meet your admirers with Meet-Date-Party Premium.</p>
          <Link to="/plans" className="button">
            Explore Premium
          </Link>
        </div>
      ) : data?.items.length ? (
        <div className="profile-grid">
          {data.items.map((p: Profile) => (
            <div key={p.id}>
              <ProfileCard p={p} />
              <small>
                {new Date(p.created_at).toLocaleDateString()} · {p.kind}
              </small>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="Your next spark is out there."
          text="Explore profiles and let someone know you’re interested."
          link="/discover"
        />
      )}
      <Pager
        offset={offset}
        setOffset={setOffset}
        more={data?.items.length === 20}
      />
    </>
  );
}
function Pager({
  offset,
  setOffset,
  more,
}: {
  offset: number;
  setOffset: (n: number) => void;
  more: boolean;
}) {
  return (
    <div className="pager">
      <button
        className="outline"
        disabled={!offset}
        onClick={() => setOffset(Math.max(0, offset - 20))}
      >
        Previous
      </button>
      <button
        className="outline"
        disabled={!more}
        onClick={() => setOffset(offset + 20)}
      >
        Next
      </button>
    </div>
  );
}
function Connections({ messages = false }: { messages?: boolean }) {
  const [offset, setOffset] = useState(0);
  const { data, error, reload } = useLoad("/matches?offset=" + offset);
  return (
    <>
      <Heading
        over="BETTER TOGETHER"
        title={
          messages ? "Good conversations start here." : "Your connections."
        }
        sub={
          messages
            ? "A small hello. A whole new possibility."
            : "The feeling is mutual. Make the first move."
        }
      />
      <LoadError error={error} onRetry={reload} />
      {!data && !error ? (
        <div className="connection-list">
          <ListSkeleton rows={4} />
        </div>
      ) : data?.items.length ? (
        <div className="connection-list">
          {data.items.map((m: any) => (
            <Link
              key={m.id}
              className="connection"
              to={"/messages/" + m.conversation_id}
            >
              <span className="avatar">{m.profile.name[0]}</span>
              <div>
                <strong>{m.profile.name}</strong>
                <p>
                  Connected {new Date(m.created_at).toLocaleDateString()}
                  {m.state === "pending" && " · say hello before it expires"}
                  {m.state === "expired" && " · expired"}
                </p>
              </div>
              {m.unread > 0 && <span className="badge">{m.unread}</span>}
              <MessageCircle size={20} />
            </Link>
          ))}
        </div>
      ) : (
        <Empty
          title="Make room for someone new."
          text="When you both like each other, your connection will appear here."
          link="/discover"
        />
      )}
      <Pager
        offset={offset}
        setOffset={setOffset}
        more={data?.items.length === 20}
      />
    </>
  );
}
function Chat() {
  const chatNavigate = useNavigate();
  const { id } = useParams(),
    { me, socket, typing } = useApp();
  const { data, error, loading: loadingMessages, reload } = useLoad(
    "/conversations/" + id + "/messages?limit=20",
  );
  // CODE-007: fetch this conversation's match directly (not via the first 50).
  const { data: match, reload: reloadMatches } = useLoad<any>(
    id ? "/conversations/" + id + "/match" : null,
  );
  const [text, setText] = useState(""),
    [err, setErr] = useState(""),
    [older, setOlder] = useState<any[]>([]),
    [loading, setLoading] = useState(false),
    [confirm, setConfirm] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setOlder([]);
  }, [id]);
  const messageIds = data?.items.map((m: any) => m.id).join(",") || "";
  useEffect(() => {
    if (messageIds) {
      void post("/conversations/" + id + "/read").catch(() => {});
      end.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [id, messageIds]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || loading) return;
    setLoading(true);
    setErr("");
    try {
      await post("/conversations/" + id + "/messages", {
        body: text,
        clientId: crypto.randomUUID(),
      });
      setText("");
      await reload();
      await reloadMatches();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }
  const blocked = match && !match.can_message;
  return (
    <div className="chat">
      <div className="chat-header">
        <Link to="/messages" aria-label="Back to messages">
          <ChevronLeft />
        </Link>
        <span className="avatar">{match?.profile?.name?.[0] || "♡"}</span>
        <strong>{match?.profile?.name || "Conversation"}</strong>
        <Link
          to={
            match?.peer_id
              ? "/safety?user=" + encodeURIComponent(match.peer_id)
              : "/safety"
          }
        >
          Safety
        </Link>
        <button className="text-button" onClick={() => setConfirm(true)}>
          Unmatch
        </button>
      </div>
      <ErrorNote error={err} />
      <LoadError error={error} onRetry={reload} />
      <MatchStatus match={match} onChange={reloadMatches} />
      <div className="message-history">
        {loadingMessages && !error && <ListSkeleton rows={3} />}
        {data?.items.length === 20 && (
          <button
            className="text-button"
            onClick={async () => {
              try {
                const d = await api(
                  "/conversations/" +
                    id +
                    "/messages?offset=" +
                    (older.length + 20),
                );
                setOlder([...d.items, ...older]);
              } catch (e: any) {
                setErr(e.message);
              }
            }}
          >
            Load earlier messages
          </button>
        )}
        {[...older, ...(data?.items || [])]
          .filter((m, i, a) => a.findIndex((x) => x.id === m.id) === i)
          .map((m: any) => (
            <div
              key={m.id}
              className={"message " + (m.sender_id === me?.id ? "mine" : "")}
            >
              {m.deleted_at ? (
                <p>
                  <em>Message deleted</em>
                </p>
              ) : (
                <p style={{ whiteSpace: "pre-line" }}>{m.body}</p>
              )}
              <small>
                {new Date(m.created_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {m.sender_id === me?.id
                  ? " · " +
                    (m.read_at ? "Read" : m.delivered_at ? "Delivered" : "Sent")
                  : ""}
              </small>
            </div>
          ))}
        {typing === id && <p className="muted">Typing…</p>}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={send}>
        <input
          aria-label="Message"
          value={text}
          maxLength={2000}
          placeholder={
            blocked
              ? match.state === "expired"
                ? "This match has expired"
                : "Waiting for their opening message"
              : "Say something kind…"
          }
          disabled={Boolean(blocked)}
          onChange={(e) => {
            setText(e.target.value);
            if (socket.current?.readyState === 1)
              socket.current.send(
                JSON.stringify({ type: "typing", conversationId: id }),
              );
          }}
        />
        <button
          aria-label="Send message"
          disabled={loading || !text.trim() || Boolean(blocked)}
        >
          <Send size={20} />
        </button>
      </form>
      {confirm && (
        <Confirm
          title="End this connection?"
          text="You won't be able to send each other messages."
          onCancel={() => setConfirm(false)}
          onConfirm={async () => {
            try {
              await remove("/matches/" + match?.id);
              chatNavigate("/matches");
            } catch (e: any) {
              setErr(e.message);
              setConfirm(false);
            }
          }}
        />
      )}
    </div>
  );
}
/** Destructive confirmation on the shared ConfirmDialog primitive (focus trap, Escape, scrim). */
function Confirm({
  title,
  text,
  onCancel,
  onConfirm,
}: {
  title: string;
  text: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmDialog
      open
      danger
      busy={busy}
      title={title}
      message={text}
      onCancel={onCancel}
      onConfirm={async () => {
        setBusy(true);
        try {
          await onConfirm();
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
function OwnProfile() {
  const { me } = useApp();
  return (
    <>
      <Heading
        over="UNAPOLOGETICALLY YOU"
        title="Your little corner."
        sub="Let the right people get to know you."
      >
        <Link className="button outline" to="/profile/edit">
          Edit profile
        </Link>
      </Heading>
      <div className="narrow">
        <ProfileCard p={me!} detail />
      </div>
    </>
  );
}
const interestOptions = [
  "Coffee",
  "Art",
  "Hiking",
  "Music",
  "Cooking",
  "Travel",
  "Books",
  "Photography",
  "Design",
  "Cinema",
  "Running",
  "Dogs",
];
const steps = [
  "Welcome",
  "Your name",
  "Your birthday",
  "Your gender",
  "Your people",
  "Your location",
  "Your distance",
  "Your age range",
  "Your story",
  "Your interests",
  "Your photos",
  "Profile preview",
  "Ready to connect",
];
function ProfileEditor({ onboarding = false }: { onboarding?: boolean }) {
  const { me, reload } = useApp(),
    nav = useNavigate();
  const [p, setP] = useState<Profile>({ ...me! }),
    [step, setStep] = useState(
      onboarding ? Math.min(me!.onboarding_step, 12) : 0,
    ),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const pref = p.preferences;
  function set(k: string, v: any) {
    setP({ ...p, [k]: v });
  }
  async function save(next = false) {
    setBusy(true);
    setError("");
    try {
      await patch("/profile/me", {
        name: p.name || undefined,
        bio: p.bio,
        gender: p.gender,
        gender_identity: p.gender_identity || null,
        pronouns: p.pronouns || null,
        orientation: p.orientation || null,
        orientation_visible: Boolean(p.orientation_visible),
        intention: p.intention || null,
        prompts: (p.prompts || []).filter((x: any) => x.answer.trim()),
        city: p.city,
        latitude: p.latitude,
        longitude: p.longitude,
        location_consent: p.location_consent,
        interests: p.interests,
        attributes: p.attributes,
        onboarding_step: next ? Math.min(13, step + 1) : step,
        ...(onboarding && step === 12 && next ? { complete: true } : {}),
      });
      await patch("/profile/preferences", {
        min_age: pref.min_age,
        max_age: pref.max_age,
        distance_km: pref.distance_km,
        genders: pref.genders,
      });
      await reload();
      setMessage("Your changes are saved.");
      if (next && step < 12) setStep(step + 1);
      else if (next) nav("/discover");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const show = (s: number) => !onboarding || step === s;
  return (
    <>
      <Heading
        over={onboarding ? `YOUR STORY · ${step + 1} OF 13` : "MAKE IT YOURS"}
        title={onboarding ? steps[step] : "A profile that feels like you."}
      />
      <div className="editor form-panel">
        {onboarding && (
          <>
            <progress value={step + 1} max={13} />
            <p className="muted">
              Your progress is saved as you go. Come back whenever you&apos;re
              ready.
            </p>
          </>
        )}
        <ErrorNote error={error} />
        {message && (
          <div className="success" role="status">
            {message}
          </div>
        )}
        {show(0) && (
          <div>
            <h2>A little you goes a long way.</h2>
            <p>
              Show up as yourself. We&apos;ll help you find people who
              appreciate it.
            </p>
          </div>
        )}
        {show(1) && (
          <label>
            First name
            <input
              value={p.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={60}
            />
          </label>
        )}
        {show(2) && (
          <div>
            <h2>Adults only. Always.</h2>
            <p>
              Your birth date was checked at registration. Only your age is
              shown to other members.
            </p>
          </div>
        )}
        {show(3) && (
          <label htmlFor="profile-gender">
            Gender
            <select
              id="profile-gender"
              aria-label="Gender"
              value={p.gender}
              onChange={(e) => set("gender", e.target.value)}
            >
              <option value="woman">Woman</option>
              <option value="man">Man</option>
              <option value="nonbinary">Nonbinary</option>
            </select>
          </label>
        )}
        {show(3) && <IdentityFields p={p} set={set} />}
        {show(4) && (
          <fieldset>
            <legend>Who would you like to meet?</legend>
            {["woman", "man", "nonbinary"].map((g) => (
              <label className="check-row" key={g}>
                <input
                  type="checkbox"
                  checked={pref.genders.includes(g)}
                  onChange={(e) =>
                    set("preferences", {
                      ...pref,
                      genders: e.target.checked
                        ? [...pref.genders, g]
                        : pref.genders.filter((x: string) => x !== g),
                    })
                  }
                />
                {g}
              </label>
            ))}
          </fieldset>
        )}
        {show(5) && (
          <>
            <label>
              City
              <input
                value={p.city}
                onChange={(e) => set("city", e.target.value)}
              />
            </label>
            <p className="muted">
              Your coordinates stay private. We show only approximate distance.
              Discovery requires your location consent.
            </p>
            <label className="check-row">
              <input
                type="checkbox"
                checked={p.location_consent}
                onChange={(e) =>
                  setP({
                    ...p,
                    location_consent: e.target.checked,
                    ...(!e.target.checked
                      ? { latitude: null, longitude: null }
                      : {}),
                  })
                }
              />
              Allow location-based discovery
            </label>
            <button
              className="outline"
              disabled={!p.location_consent}
              onClick={() =>
                navigator.geolocation.getCurrentPosition(
                  (pos) =>
                    setP({
                      ...p,
                      latitude: pos.coords.latitude,
                      longitude: pos.coords.longitude,
                    }),
                  () =>
                    setError(
                      "Location unavailable. Allow access in your browser and retry.",
                    ),
                )
              }
            >
              <MapPin size={17} />
              Use my current location
            </button>
            {p.latitude !== null && (
              <p className="success">Location saved privately</p>
            )}
          </>
        )}
        {show(6) && (
          <label>
            Maximum distance: {pref.distance_km} km
            <input
              type="range"
              min={1}
              max={500}
              value={pref.distance_km}
              onChange={(e) =>
                set("preferences", { ...pref, distance_km: +e.target.value })
              }
            />
          </label>
        )}
        {show(7) && (
          <div className="two-col">
            <label>
              Minimum age
              <input
                type="number"
                min={18}
                max={100}
                value={pref.min_age}
                onChange={(e) =>
                  set("preferences", { ...pref, min_age: +e.target.value })
                }
              />
            </label>
            <label>
              Maximum age
              <input
                type="number"
                min={18}
                max={100}
                value={pref.max_age}
                onChange={(e) =>
                  set("preferences", { ...pref, max_age: +e.target.value })
                }
              />
            </label>
          </div>
        )}
        {show(8) && (
          <>
            <label>
              Your story
              <textarea
                aria-label="Your story"
                value={p.bio}
                maxLength={500}
                onChange={(e) => set("bio", e.target.value)}
                placeholder="A few things that make you, you…"
              />
              <small>{p.bio.length}/500</small>
            </label>
            <IntentionField p={p} set={set} />
            <PromptsEditor
              value={p.prompts || []}
              onChange={(v) => set("prompts", v)}
            />
            {[
              "Looking for",
              "My ideal Sunday",
              "Languages",
              "Lifestyle",
              "Job",
              "School",
            ].map((k) => (
              <label key={k}>
                {k}
                <input
                  value={p.attributes[k] || ""}
                  maxLength={150}
                  onChange={(e) =>
                    set("attributes", { ...p.attributes, [k]: e.target.value })
                  }
                />
              </label>
            ))}
          </>
        )}
        {show(9) && (
          <>
            <h2>Your kind of things</h2>
            <div className="chips selectable">
              {interestOptions.map((x) => (
                <button
                  key={x}
                  aria-pressed={p.interests.includes(x)}
                  className={p.interests.includes(x) ? "chosen" : ""}
                  onClick={() =>
                    set(
                      "interests",
                      p.interests.includes(x)
                        ? p.interests.filter((i) => i !== x)
                        : [...p.interests, x].slice(0, 12),
                    )
                  }
                >
                  {x}
                </button>
              ))}
            </div>
          </>
        )}
        {show(10) && (
          <>
            <h2>Show a little personality</h2>
            <p>JPEG, PNG or WebP, up to 8 MB. First photo is your cover.</p>
            <div className="photo-grid">
              {p.photos.map((photo, i) => (
                <div key={photo.id}>
                  <img src={photo.url} alt={"Your photo " + (i + 1)} />
                  {photo.moderation_status === "pending" && (
                    <small>Awaiting review</small>
                  )}
                  {photo.moderation_status === "rejected" && (
                    <small>Not approved. Please replace this photo.</small>
                  )}
                  <button
                    aria-label={"Remove photo " + (i + 1)}
                    className="icon-button"
                    onClick={async () => {
                      try {
                        await remove("/profile/photos/" + photo.id);
                        set(
                          "photos",
                          p.photos.filter((x) => x.id !== photo.id),
                        );
                        await reload();
                      } catch (e: any) {
                        setError(e.message);
                      }
                    }}
                  >
                    <X size={16} />
                  </button>
                  {i > 0 && (
                    <button
                      className="text-button"
                      onClick={async () => {
                        const photos = [...p.photos];
                        [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]];
                        try {
                          await patch("/profile/photos/order", {
                            ids: photos.map((x) => x.id),
                          });
                          set("photos", photos);
                        } catch (e: any) {
                          setError(e.message);
                        }
                      }}
                    >
                      Move earlier
                    </button>
                  )}
                </div>
              ))}
            </div>
            <label className="upload">
              <Camera />
              Add photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setBusy(true);
                  setError("");
                  try {
                    const form = new FormData();
                    form.append("photo", f);
                    const result = await api("/profile/photos", {
                      method: "POST",
                      body: form,
                    });
                    set("photos", [...p.photos, result]);
                    await reload();
                  } catch (e: any) {
                    setError(e.message);
                  } finally {
                    setBusy(false);
                    e.target.value = "";
                  }
                }}
              />
            </label>
          </>
        )}
        {show(11) && <ProfileCard p={p} detail />}
        {onboarding && show(12) && (
          <>
            <h2>You&apos;re almost there.</h2>
            <p>
              We&apos;ll check that your email, photo and profile details are
              ready. Then it&apos;s time for your next hello.
            </p>
          </>
        )}
        <div className="form-actions">
          {onboarding && step > 0 && (
            <button className="outline" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button disabled={busy} onClick={() => save(onboarding)}>
            {busy
              ? "Saving…"
              : onboarding
                ? step === 12
                  ? "Join discovery"
                  : "Save & continue"
                : "Save profile"}
            <ArrowRight size={16} />
          </button>
          {onboarding && (
            <button
              className="text-button"
              disabled={busy}
              onClick={() => save(false)}
            >
              Save for later
            </button>
          )}
        </div>
      </div>
    </>
  );
}
function Preferences() {
  const { me, reload } = useApp();
  const [p, setP] = useState({ ...me!.preferences }),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  return (
    <>
      <Heading
        title="Your kind of connection."
        sub="A few preferences. A world of possibilities."
      />
      <form
        className="form-panel"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await patch("/profile/preferences", p);
            await reload();
            setSaved(true);
            setError("");
          } catch (e: any) {
            setError(e.message);
          }
        }}
      >
        <label>
          Distance: {p.distance_km} km
          <input
            type="range"
            min={1}
            max={500}
            value={p.distance_km}
            onChange={(e) => setP({ ...p, distance_km: +e.target.value })}
          />
        </label>
        <div className="two-col">
          <label>
            Minimum age
            <input
              type="number"
              min={18}
              max={100}
              value={p.min_age}
              onChange={(e) => setP({ ...p, min_age: +e.target.value })}
            />
          </label>
          <label>
            Maximum age
            <input
              type="number"
              min={18}
              max={100}
              value={p.max_age}
              onChange={(e) => setP({ ...p, max_age: +e.target.value })}
            />
          </label>
        </div>
        <fieldset>
          <legend>Interested in</legend>
          {["woman", "man", "nonbinary"].map((g) => (
            <label className="check-row" key={g}>
              <input
                type="checkbox"
                checked={p.genders.includes(g)}
                onChange={(e) =>
                  setP({
                    ...p,
                    genders: e.target.checked
                      ? [...p.genders, g]
                      : p.genders.filter((x: string) => x !== g),
                  })
                }
              />
              {g}
            </label>
          ))}
        </fieldset>
        <IntentPreferences p={p} setP={setP} />
        <ErrorNote error={error} />
        {saved && <div className="success">Preferences saved.</div>}
        <button>Save preferences</button>
      </form>
    </>
  );
}
function SettingsPage({ onLogout }: { onLogout: () => Promise<void> }) {
  const { me, reload } = useApp();
  const [error, setError] = useState("");
  async function update(d: unknown) {
    try {
      await patch("/profile/me", d);
      await reload();
    } catch (e: any) {
      setError(e.message);
    }
  }
  return (
    <>
      <Heading title="Your experience. Your way." />
      <div className="form-panel">
        <h2>Privacy & discovery</h2>
        <label className="check-row">
          <input
            type="checkbox"
            checked={me!.visible}
            onChange={(e) => update({ visible: e.target.checked })}
          />
          Show me in discovery
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={me!.hide_distance}
            onChange={(e) => update({ hide_distance: e.target.checked })}
          />
          Hide my distance
        </label>
        <MessageFirstSetting me={me!} update={update} />
        <label className="check-row">
          <input
            type="checkbox"
            checked={me!.location_consent}
            onChange={(e) => update({ location_consent: e.target.checked })}
          />
          Location consent
        </label>
        <Link to="/profile/edit">Update location and profile</Link>
        <h2>Notifications</h2>
        {["match", "message", "like", "account"].map((k) => (
          <label className="check-row" key={k}>
            <input
              type="checkbox"
              checked={me!.notification_preferences[k]}
              onChange={(e) =>
                update({
                  notification_preferences: {
                    ...me!.notification_preferences,
                    [k]: e.target.checked,
                  },
                })
              }
            />
            {k} notifications
          </label>
        ))}
        <div className="settings-links">
          <Link to="/preferences">
            Discovery preferences <ChevronRight size={18} />
          </Link>
          <Link to="/plans">
            Membership & billing <ChevronRight size={18} />
          </Link>
          <Link to="/safety">
            Safety & blocked people <ChevronRight size={18} />
          </Link>
          <Link to="/account">
            Account management <ChevronRight size={18} />
          </Link>
        </div>
        <ErrorNote error={error} />
        <button
          className="outline"
          onClick={() => onLogout().catch((e) => setError(e.message))}
        >
          <LogOut size={17} />
          Log out
        </button>
      </div>
    </>
  );
}
function Notifications() {
  const [offset, setOffset] = useState(0);
  const { data, error, loading, reload } = useLoad(
    "/notifications?offset=" + offset,
  );
  return (
    <>
      <Heading title="A little news for you." />
      <LoadError error={error} onRetry={reload} />
      {loading && !error ? (
        <div className="notification-list">
          <ListSkeleton rows={4} />
        </div>
      ) : error && !data ? null : data?.items.length ? (
        <div className="notification-list">
          {data.items.map((n: any) => (
            <div
              key={n.id}
              className={"notification " + (!n.read_at ? "unread" : "")}
            >
              <Bell size={20} />
              <div>
                <strong>{n.body}</strong>
                <p>{new Date(n.created_at).toLocaleString()}</p>
              </div>
              {!n.read_at && (
                <button
                  className="text-button"
                  onClick={async () => {
                    await patch("/notifications/" + n.id + "/read", {});
                    await reload();
                  }}
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="All quiet for now."
          text="We'll let you know when there's a new spark."
        />
      )}
      <Pager
        offset={offset}
        setOffset={setOffset}
        more={data?.items.length === 20}
      />
    </>
  );
}
function Plans() {
  const { data, error, reload } = useLoad("/subscriptions");
  const [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <Heading
        over="MORE WAYS TO CONNECT"
        title="Make room for more."
        sub="A little extra possibility. Always your choice."
      />
      <ErrorNote error={err} />
      <LoadError error={error} onRetry={reload} />
      <div className="plans">
        {[
          [
            "free",
            "Free",
            "Your first hello",
            [
              "Real profiles & discovery",
              "Mutual matches",
              "Private conversations",
            ],
          ],
          [
            "plus",
            "Plus",
            "A little extra spark",
            [
              "Everything in Free",
              "Enhanced interest",
              "More ways to stand out",
            ],
          ],
          [
            "premium",
            "Premium",
            "See the possibilities",
            [
              "Everything in Plus",
              "See who likes you",
              "Find your mutual spark sooner",
            ],
          ],
        ].map(([key, name, tag, features]: any) => (
          <div
            className={"plan " + (key === "premium" ? "featured" : "")}
            key={key}
          >
            <Star size={25} />
            <h2>Meet-Date-Party {name}</h2>
            <p>{tag}</p>
            <div className="plan-price">
              {key === "free" ? "€0" : "Paid plan"}
              <small>
                {key === "free"
                  ? "Free to connect"
                  : "Price shown at secure checkout"}
              </small>
            </div>
            <ul>
              {features.map((f: string) => (
                <li key={f}>
                  <Check size={16} />
                  {f}
                </li>
              ))}
            </ul>
            {data?.plan === key ? (
              <span className="pill">Your current plan</span>
            ) : (
              key !== "free" && (
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const d = await post("/subscriptions/checkout", {
                        plan: key,
                      });
                      location.assign(d.url);
                    } catch (e: any) {
                      setErr(e.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Explore {name}
                  <ArrowRight size={17} />
                </button>
              )
            )}
          </div>
        ))}
      </div>
      <p className="muted">
        Payments are processed securely by Stripe. Your membership activates as
        soon as Stripe confirms the payment.
      </p>
      <h2>Your membership history</h2>
      {data?.history.length ? (
        data.history.map((s: any) => (
          <p key={s.id}>
            {s.plan} · {s.status} ·{" "}
            {new Date(s.created_at).toLocaleDateString()}
          </p>
        ))
      ) : (
        <p className="muted">No paid membership yet.</p>
      )}
    </>
  );
}
function Checkout() {
  const { data, error, loading, reload } = useLoad("/subscriptions");
  return (
    <>
      <Heading title="Checking your membership." />
      <LoadError error={error} onRetry={reload} />
      {loading && !error && <ListSkeleton rows={2} />}
      <div className="form-panel">
        <h2>
          {data?.plan && data.plan !== "free"
            ? "Your membership is active"
            : "Waiting for provider confirmation"}
        </h2>
        <p>
          Your plan is {data?.plan || "being checked"}. Returning from checkout
          does not confirm a payment.
        </p>
        <Link to="/plans">View membership status</Link>
      </div>
    </>
  );
}
function Safety() {
  const askConfirm = useConfirm();
  const user = new URLSearchParams(location.search).get("user");
  const { data, reload } = useLoad("/blocks");
  const { me } = useApp();
  const { data: matchList } = useLoad("/matches?limit=50");
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [confirm, setConfirm] = useState(false);
  return (
    <>
      <Heading
        over="YOU COME FIRST"
        title="Connection with confidence."
        sub="Your boundaries matter. We're here to help you keep them."
      />
      <div className="safety-grid">
        <div className="form-panel">
          <Shield size={30} />
          <h2>Keep your first hello safe.</h2>
          <p>
            Take your time getting to know someone. Keep personal details
            private, meet in a public place and tell someone you trust where
            you&apos;re going.
          </p>
          <p>
            Never send money to someone you haven&apos;t met. If something feels
            wrong, you can end the conversation, block or report.
          </p>
          <p>
            If you are in immediate danger, contact your local emergency
            services.
          </p>
          <p>
            <a href="/safety">Read the full Meet-Date-Party safety guide</a>
          </p>
        </div>
        <div className="form-panel">
          <h2>Report a concern</h2>
          <p>
            Only moderators see reports. <a href="/safety#report">How reporting works</a>
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                const d = await post("/users/" + f.get("user") + "/report", {
                  reason: f.get("reason"),
                  category: f.get("category"),
                });
                setMessage(d.message);
                setError("");
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            <label>
              Member ID
              <input
                name="user"
                defaultValue={user || ""}
                required
                placeholder="Member UUID"
              />
            </label>
            <label>
              Category
              <select name="category" defaultValue="other" required>
                {REPORT_CATEGORIES.map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              What happened?
              <textarea name="reason" minLength={5} maxLength={1500} required />
            </label>
            <button>Submit report</button>
          </form>
          {user && (
            <button className="outline" onClick={() => setConfirm(true)}>
              Block this member
            </button>
          )}
        </div>
      </div>
      <ErrorNote error={error} />
      {message && <div className="success">{message}</div>}
      <div className="safety-grid">
        <VerificationPanel me={me!} />
        <SafetyTips />
        <DatePlans matches={matchList?.items || []} />
      </div>
      <h2>Blocked people</h2>
      {data?.items.length ? (
        data.items.map((p: any) => (
          <div className="notification" key={p.id}>
            <strong>{p.name}</strong>
            <button
              className="text-button"
              onClick={async () => {
                if (
                  !(await askConfirm({
                    title: `Unblock ${p.name}?`,
                    message: "This also unblocks them in the Meet-Date-Party social app.",
                    confirmLabel: "Unblock",
                  }))
                )
                  return;
                try {
                  await remove("/users/" + p.id + "/block");
                  await reload();
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              Unblock
            </button>
          </div>
        ))
      ) : (
        <p className="muted">You haven&apos;t blocked anyone.</p>
      )}
      {confirm && (
        <Confirm
          title="Block this member?"
          text="This ends your match and prevents further communication."
          onCancel={() => setConfirm(false)}
          onConfirm={async () => {
            try {
              await post("/users/" + user + "/block");
              setConfirm(false);
              setMessage("Member blocked.");
              await reload();
            } catch (e: any) {
              setError(e.message);
              setConfirm(false);
            }
          }}
        />
      )}
    </>
  );
}
function Account() {
  const { me } = useApp();
  const accountRouter = useNextRouter();
  const [error, setError] = useState(""),
    [confirm, setConfirm] = useState(false),
    [pw, setPw] = useState("");
  return (
    <>
      <Heading title="Your dating account." />
      <div className="form-panel">
        <p>{me!.email}</p>
        <p>Email {me!.email_verified ? "verified" : "awaiting verification"}</p>
        <h2>Delete dating profile</h2>
        <p>
          This hides your dating profile and ends your matches. Your Meet-Date-Party
          account remains available. Some records are retained for safety and
          billing obligations.
        </p>
        <label>
          Type DELETE to confirm
          <input
            type="text"
            autoComplete="off"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
        </label>
        <ErrorNote error={error} />
        <button
          className="danger"
          disabled={pw !== "DELETE"}
          onClick={() => setConfirm(true)}
        >
          Delete dating profile
        </button>
      </div>
      {confirm && (
        <Confirm
          title="Delete your dating profile?"
          text="Your dating profile is hidden right away and permanently deleted after 30 days (photos, matches, likes, date of birth; messages you sent show as 'Message deleted'). You can restore it from the dating page until then. Your Meet-Date-Party account remains available."
          onCancel={() => setConfirm(false)}
          onConfirm={async () => {
            try {
              await remove("/account", { confirmation: "DELETE" });
              accountRouter.push("/settings");
            } catch (e: any) {
              setError(e.message);
              setConfirm(false);
            }
          }}
        />
      )}
    </>
  );
}
function PhotoReview({
  photos,
  onChange,
}: {
  photos: any[];
  onChange: () => Promise<void>;
}) {
  const [selected, setSelected] = useState<any>(null),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  return (
    <>
      <h2>Photo moderation</h2>
      <ErrorNote error={error} />
      {photos.length ? (
        <div className="photo-review-grid">
          {photos.map((p) => (
            <div className="photo-review" key={p.id}>
              <img
                src={"/api/dating/v1/media/" + p.id}
                alt={p.name + " pending profile photo"}
              />
              <strong>{p.name}</strong>
              <button
                className="outline"
                onClick={() => {
                  setSelected(p);
                  setReason("");
                }}
              >
                Review photo
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No photos awaiting review.</p>
      )}
      {selected && (
        <div className="modal-backdrop">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Review photo"
            className="modal"
          >
            <h2>Review {selected.name}&apos;s photo</h2>
            <img
              className="review-preview"
              src={"/api/v1/media/" + selected.id}
              alt="Photo awaiting decision"
            />
            <label>
              Moderation reason
              <textarea
                value={reason}
                minLength={5}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {["approved", "rejected"].map((status) => (
              <button
                key={status}
                disabled={reason.trim().length < 5}
                onClick={async () => {
                  try {
                    await patch("/admin/photos/" + selected.id, {
                      status,
                      reason,
                    });
                    setSelected(null);
                    await onChange();
                  } catch (e: any) {
                    setError(e.message);
                  }
                }}
              >
                {status === "approved" ? "Approve photo" : "Reject photo"}
              </button>
            ))}
            <button className="outline" onClick={() => setSelected(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}
function Admin() {
  const { me } = useApp();
  const [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<any>(null),
    [reason, setReason] = useState(""),
    [debouncedSearch, setDebouncedSearch] = useState("");
  // CODE-006: debounce search so each keystroke does not refetch.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const isAdmin = me?.role === "admin";
  // CODE-006: only request admin data once the role is confirmed.
  const {
    data,
    error: loadError,
    loading,
    reload,
  } = useLoad(
    isAdmin
      ? "/admin/overview?search=" + encodeURIComponent(debouncedSearch)
      : null,
  );
  if (!isAdmin)
    return (
      <Empty title="Private area" text="Administrator access is required." />
    );
  return (
    <>
      <Heading over="Dating operations" title="Care for the community." />
      <ErrorNote error={error} />
      <LoadError error={loadError} onRetry={reload} />
      {loading && !loadError && <ListSkeleton rows={5} />}
      {data && (
        <>
          <div className="stats">
            {Object.entries(data.stats).map(([k, v]) => (
              <div key={k}>
                <strong>{String(v)}</strong>
                <span>{k}</span>
              </div>
            ))}
          </div>
          <label>
            Search members
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u: any) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>{u.status}</td>
                    <td>
                      {u.role !== "admin" && u.status !== "deleted" && (
                        <button
                          className="text-button"
                          onClick={() => setSelected(u)}
                        >
                          {u.status === "active" ? "Suspend" : "Restore"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Reports & moderation</h2>
          {data.reports.map((r: any) => (
            <div className="notification" key={r.id}>
              <div>
                <strong>{r.reason}</strong>
                <p>
                  {r.category ? r.category.replaceAll("_", " ") + " · " : ""}
                  Member {r.target_id} · {r.status}
                </p>
              </div>
              {["reviewed", "dismissed"].map((status) => (
                <button
                  className="text-button"
                  key={status}
                  onClick={async () => {
                    await patch("/admin/reports/" + r.id, { status });
                    await reload();
                  }}
                >
                  {status}
                </button>
              ))}
            </div>
          ))}
          <PhotoReview photos={data.pendingPhotos || []} onChange={reload} />
          <VerificationReview
            items={data.pendingVerifications || []}
            onChange={reload}
          />
          <h2>Subscriptions</h2>
          {data.subscriptions.map((s: any) => (
            <p key={s.id}>
              {s.user_id} · {s.plan} · {s.status}
            </p>
          ))}
          <h2>Audit log</h2>
          {data.audit.map((a: any) => (
            <p className="audit" key={a.id}>
              {new Date(a.created_at).toLocaleString()} · {a.action} ·{" "}
              {a.actor_id}
            </p>
          ))}
        </>
      )}
      {selected && (
        <div className="modal-backdrop">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Moderate member"
          >
            <h2>
              {selected.status === "active" ? "Suspend" : "Restore"}{" "}
              {selected.name}
            </h2>
            <label>
              Reason
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button
              disabled={reason.trim().length < 5}
              onClick={async () => {
                try {
                  await post("/admin/users/" + selected.id + "/status", {
                    status:
                      selected.status === "active" ? "suspended" : "active",
                    reason,
                  });
                  setSelected(null);
                  setReason("");
                  await reload();
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              Apply action
            </button>
            <button className="outline" onClick={() => setSelected(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}
function AccessibilitySupport() {
  const loc = useLocation();
  useEffect(() => {
    const main = document.getElementById("main-content");
    if (main) {
      main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    }
  }, [loc.pathname]);
  useEffect(() => {
    let active: HTMLElement | null = null,
      previous: HTMLElement | null = null;
    const observer = new MutationObserver(() => {
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
      if (dialog && dialog !== active) {
        previous = document.activeElement as HTMLElement;
        active = dialog;
        dialog.querySelector<HTMLElement>("button,a,input,textarea")?.focus();
      } else if (!dialog && active) {
        active = null;
        previous?.focus();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !active) return;
      const items = [
        ...active.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href],input:not(:disabled),textarea,[tabindex="0"]',
        ),
      ];
      if (!items.length) return;
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <a className="dating-skip-link" href="#main-content">
      Skip to main content
    </a>
  );
}
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="auth-page">
        <h1>Something went wrong.</h1>
        <p>Refresh to reconnect to Meet-Date-Party.</p>
        <button onClick={() => location.reload()}>Try again</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
function SharedAccountRedirect({ signup = false }: { signup?: boolean }) {
  const router = useNextRouter();
  useEffect(() => {
    router.replace((signup ? "/register" : "/login") + "?next=" + encodeURIComponent("/dating"));
  }, [router, signup]);
  return <p>Opening your shared account…</p>;
}
function Enrollment({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="dating-enroll">
      <span className="eyebrow">ONE ACCOUNT. MORE POSSIBILITIES.</span>
      <h1>Make room for a real connection.</h1>
      <p>
        Your Meet-Date-Party account is already connected. Confirm your date of birth to
        set up a private dating profile. Your birthday stays private; only your
        age is shown.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await post("/unified/enroll", {
              dob: new FormData(e.currentTarget).get("dob"),
            });
            onDone();
          } catch (e: any) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Date of birth
          <input
            name="dob"
            type="date"
            required
            max={new Date(new Date().setFullYear(new Date().getFullYear() - 18))
              .toISOString()
              .slice(0, 10)}
          />
        </label>
        <button disabled={busy}>
          {busy ? "Connecting…" : "Create dating profile"}
        </button>
      </form>
      {error && (
        <p className="dating-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export default function DatingApp({ socialUser }: { socialUser: SocialUser }) {
  const [ready, setReady] = useState(false),
    [enroll, setEnroll] = useState(false),
    [pending, setPending] = useState<string | null>(null),
    [error, setError] = useState("");
  const bootstrap = useCallback(async () => {
    try {
      const d = await api("/unified/me");
      setEnroll(d.enrollmentRequired);
      setPending(d.pendingDeletion?.scheduledFor ?? null);
      setReady(true);
      setError("");
    } catch (e: any) {
      setError(e.message);
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);
  return (
    <SocialContext.Provider value={socialUser}>
      <ErrorBoundary>
        {!ready || error || enroll || pending ? (
          <SocialShell user={socialUser} activeRoute="/dating/discover">
            {!ready ? (
              <div className="dating-loading">
                <ProfileCardSkeleton label="Loading your connections" />
              </div>
            ) : error ? (
              <div className="dating-error" role="alert">
                {error}
                <p>
                  <a href="/login">Sign in to your shared account</a>
                </p>
                <button onClick={() => void bootstrap()}>Retry</button>
              </div>
            ) : pending ? (
              <div className="dating-error" role="status">
                Your dating profile is scheduled for deletion on{" "}
                {new Date(pending).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" })}. It is
                hidden until then.
                <p>
                  <button
                    onClick={async () => {
                      try {
                        await post("/unified/restore", {});
                        await bootstrap();
                      } catch (e: any) {
                        setError(e.message);
                      }
                    }}
                  >
                    Restore my dating profile
                  </button>
                </p>
              </div>
            ) : (
              <Enrollment onDone={() => void bootstrap()} />
            )}
          </SocialShell>
        ) : (
          <BrowserRouter basename="/dating">
            <AccessibilitySupport />
            <App />
          </BrowserRouter>
        )}
      </ErrorBoundary>
    </SocialContext.Provider>
  );
}
