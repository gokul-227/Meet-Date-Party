"use client";
// "From around the web" (docs/ops/WEB_POSTS.md): public posts from outside sources, always labelled with the source,
// the author as the source gives it, the date and a link that opens the original. Never shown as member posts.
// Loaded in the browser only (the API answers with X-Robots-Tag: noindex), so search engines never see it as our text.
// Actions: Discuss (a normal member post linking to it), Share with a community, Plan an outing, Report, Hide (this
// browser only). Signed-out visitors can read everything; actions ask them to sign up first.
import { Drama, Ellipsis, ExternalLink, EyeOff, Flag, Globe2, Heart, MessageSquare, Music, PartyPopper, Share2, TentTree, UsersRound, Utensils, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { AuthGate } from "@/components/auth-gate";
import { ReportOrBlockDialog } from "@/components/safety/report-or-block";
import { Button, Modal, Textarea, useToast } from "@/components/ui";
import "./web-posts.css";

export type WebPost = {
  id: string;
  title: string;
  excerpt: string;
  author: string;
  authorUrl: string;
  url: string;
  language: string;
  publishedAt: string;
  topics: string[];
  source: { name: string; homepage: string; attribution: string; license: string; licenseUrl: string };
};

export const WEB_TOPIC_LABELS: [slug: string, label: string][] = [
  ["concerts", "Concerts and live music"],
  ["nightlife", "Parties and nightlife"],
  ["festivals", "Festivals"],
  ["theatre", "Dance and shows"],
  ["food-drink", "Food and drink"],
  ["singles", "Dating and meeting people"],
];

/** Short posts have no title of their own, so theirs is the start of the text: go on from there, never say it twice. */
function moreText(p: WebPost) {
  const title = p.title.replace(/…$/, "");
  if (!p.excerpt.toLowerCase().startsWith(title.slice(0, 40).toLowerCase())) return p.excerpt;
  const rest = p.excerpt.slice(title.length).trim();
  return rest.length > 40 ? `… ${rest}` : "";
}

/** Outside pictures are not ours to copy, so each topic brings its own colour and icon. */
const TOPIC_LOOK: Record<string, { tone: string; icon: LucideIcon }> = {
  concerts: { tone: "violet", icon: Music },
  nightlife: { tone: "pink", icon: PartyPopper },
  festivals: { tone: "orange", icon: TentTree },
  theatre: { tone: "blue", icon: Drama },
  "food-drink": { tone: "green", icon: Utensils },
  singles: { tone: "rose", icon: Heart },
  other: { tone: "violet", icon: Globe2 },
};

const HIDDEN_KEY = "mdp:web-posts:hidden";
function readHidden(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(-300) : [];
  } catch {
    return [];
  }
}

/** Posts hidden in this browser ("Hide"). Nothing is sent to the server. */
function useHidden() {
  const [hidden, setHidden] = useState<string[]>([]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser storage after the first render (none on the server)
  useEffect(() => setHidden(readHidden()), []);
  const hide = useCallback((id: string) => {
    const next = [...readHidden().filter((x) => x !== id), id].slice(-300);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {}
    setHidden(next);
  }, []);
  return { hidden, hide };
}

export const webPostsPath = (o: { city?: string | null; topic?: string | null; before?: string | null; limit?: number }) => {
  const q = new URLSearchParams();
  if (o.city) q.set("city", o.city);
  if (o.topic) q.set("topic", o.topic);
  if (o.before) q.set("before", o.before);
  q.set("limit", String(o.limit ?? 10));
  return `web-posts?${q}`;
};

function ago(iso: string) {
  const d = new Date(iso);
  const h = Math.round((Date.now() - +d) / 3_600_000);
  if (h < 1) return "just now";
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return days < 8 ? `${days} day${days === 1 ? "" : "s"} ago` : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

type Mode = null | "discuss" | "share" | "report";

export function WebPostCard({ post, signedIn, city, onHide, headingLevel = 2 }: { post: WebPost; signedIn: boolean; city?: string | null; onHide: (id: string) => void; headingLevel?: 1 | 2 }) {
  const [mode, setMode] = useState<Mode>(null);
  const outing = `/go-together/new?${new URLSearchParams({ title: post.title.slice(0, 80), ...(city ? { city } : {}) })}`;
  const look = TOPIC_LOOK[post.topics.find((t) => t in TOPIC_LOOK) ?? ""] ?? TOPIC_LOOK.other;
  const Icon = look.icon;
  const text = moreText(post);
  const T = headingLevel === 1 ? "h2" : "h3";
  const external = { target: "_blank", rel: "noopener noreferrer nofollow" };
  return (
    <article className="wp-card" lang={post.language || undefined} aria-labelledby={`wp-${post.id}`}>
      <div className="wp-top" data-tone={look.tone}>
        <Icon size={64} strokeWidth={1.5} aria-hidden />
        <span>
          <Globe2 size={16} aria-hidden /> From{" "}
          {post.source.homepage ? <a href={post.source.homepage} {...external}>{post.source.name}</a> : post.source.name}
        </span>
      </div>
      <T id={`wp-${post.id}`} className="wp-title">
        <a href={post.url} {...external} rel="noopener noreferrer nofollow ugc">
          {post.title} <ExternalLink size={16} aria-label="opens the original" />
        </a>
      </T>
      {text && <p className="wp-excerpt">{text}</p>}
      <p className="wp-credit">
        {post.author && (
          <>
            {post.authorUrl ? <a href={post.authorUrl} {...external}>{post.author}</a> : post.author}
            {" · "}
          </>
        )}
        <time dateTime={post.publishedAt}>{ago(post.publishedAt)}</time>
        {" · "}
        {post.source.licenseUrl ? <a href={post.source.licenseUrl} {...external}>{post.source.attribution}</a> : post.source.attribution}
      </p>
      <div className="wp-actions">
        <AuthGate action="go-together" title="Sign up to plan an outing" payload={{ kind: "nav", href: outing }}>
          <Link className="mdp-btn mdp-primary" href={outing} prefetch={false}><UsersRound size={18} aria-hidden /> Go with someone</Link>
        </AuthGate>
        <AuthGate action="comment" title="Sign up to discuss this" payload={{ kind: "none" }}>
          <Button onClick={() => setMode("discuss")}><MessageSquare size={18} aria-hidden /> Discuss</Button>
        </AuthGate>
        <details className="wp-more" onKeyDown={(e) => { if (e.key === "Escape") { e.currentTarget.open = false; e.currentTarget.querySelector("summary")?.focus(); } }}>
          <summary aria-label={`More for “${post.title.slice(0, 60)}”`}><Ellipsis size={20} aria-hidden /></summary>
          <div>
            <AuthGate action="share" title="Sign up to share this with a community" payload={{ kind: "none" }}>
              <Button variant="ghost" onClick={() => setMode("share")}><Share2 size={18} aria-hidden /> Share with a community</Button>
            </AuthGate>
            <Button variant="ghost" onClick={() => onHide(post.id)}><EyeOff size={18} aria-hidden /> Hide</Button>
            <AuthGate action="report" payload={{ kind: "none" }}>
              <Button variant="ghost" onClick={() => setMode("report")}><Flag size={18} aria-hidden /> Report</Button>
            </AuthGate>
          </div>
        </details>
      </div>
      {signedIn && mode === "discuss" && <DiscussDialog post={post} onClose={() => setMode(null)} />}
      {signedIn && mode === "share" && <ShareDialog post={post} onClose={() => setMode(null)} />}
      {signedIn && mode === "report" && <ReportOrBlockDialog targetType="WEBPOST" targetId={post.id} onClose={() => setMode(null)} />}
    </article>
  );
}

function DiscussDialog({ post, onClose }: { post: WebPost; onClose: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send() {
    setBusy(true);
    setError("");
    try {
      await api(`web-posts/${post.id}/discuss`, { note });
      toast("Posted to your feed with a link to the original.");
      onClose();
    } catch (e) {
      setError((e as Error).message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title="Discuss on Meet-Date-Party" onClose={onClose}>
      <p className="mdp-muted">This makes a public post of yours with a link to “{post.title.slice(0, 120)}” (from {post.source.name}).</p>
      <Textarea label="What do you want to say? (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={4} />
      {error && <p role="alert" className="wp-error">{error}</p>}
      <div className="wp-dialog-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={send} disabled={busy}>Post</Button>
      </div>
    </Modal>
  );
}

type MyCommunity = { id: string; slug: string; name: string };
function ShareDialog({ post, onClose }: { post: WebPost; onClose: () => void }) {
  const toast = useToast();
  const [groups, setGroups] = useState<MyCommunity[] | null>(null);
  const [pick, setPick] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ items: MyCommunity[] }>("communities/mine")
      .then((r) => {
        setGroups(r.items);
        setPick(r.items[0]?.slug ?? "");
      })
      .catch((e: Error) => {
        setGroups([]);
        setError(e.message);
      });
  }, []);
  async function send() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ community: { name: string } }>(`web-posts/${post.id}/share`, { community: pick, note });
      toast(`Shared in ${r.community.name}.`);
      onClose();
    } catch (e) {
      setError((e as Error).message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title="Share with a community" onClose={onClose}>
      {groups === null ? (
        <p className="mdp-muted" role="status">Loading your communities…</p>
      ) : groups.length === 0 ? (
        <p>You are not in any community yet. <Link href="/communities">Find one to join</Link>.</p>
      ) : (
        <>
          <label className="wp-field">
            <span>Community</span>
            <select value={pick} onChange={(e) => setPick(e.target.value)}>
              {groups.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
            </select>
          </label>
          <Textarea label="Add a note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={3} />
        </>
      )}
      {error && <p role="alert" className="wp-error">{error}</p>}
      <div className="wp-dialog-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={send} disabled={busy || !pick}>Share</Button>
      </div>
    </Modal>
  );
}

/**
 * A block of outside posts. Renders nothing while loading or when there are none (unless `full`), so pages without
 * posts look exactly as before. `full` adds topic chips and "Show more" (the /discover/web page).
 */
export function WebPostsBlock({
  signedIn,
  city,
  cityName,
  topic: initialTopic = null,
  limit = 4,
  full = false,
  headingLevel = 2,
}: {
  signedIn: boolean;
  city?: string | null;
  cityName?: string;
  topic?: string | null;
  limit?: number;
  full?: boolean;
  headingLevel?: 1 | 2;
}) {
  const [topic, setTopic] = useState<string | null>(initialTopic);
  const [items, setItems] = useState<WebPost[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { hidden, hide } = useHidden();
  const load = useCallback(
    async (before: string | null) => {
      setBusy(true);
      setError("");
      try {
        const r = await api<{ items: WebPost[]; next: string | null }>(webPostsPath({ city, topic, before, limit }));
        setItems((cur) => (before && cur ? [...cur, ...r.items.filter((p) => !cur.some((c) => c.id === p.id))] : r.items));
        setNext(r.next);
      } catch (e) {
        setError((e as Error).message || "Could not load posts from the web.");
        setItems((cur) => cur ?? []);
      } finally {
        setBusy(false);
      }
    },
    [city, topic, limit],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- starts the fetch for the current city and topic
    void load(null);
  }, [load]);
  const shown = (items ?? []).filter(
    (p, i, all) => !hidden.includes(p.id) && all.findIndex((x) => x.title === p.title && x.author === p.author) === i,
  );
  if (!full && !shown.length) return null;
  const H = headingLevel === 1 ? "h1" : "h2";
  const more = `/discover/web${city ? `?city=${encodeURIComponent(city)}` : topic ? `?topic=${encodeURIComponent(topic)}` : ""}`;
  return (
    <section className="wp-block" aria-labelledby={`wp-h-${city ?? ""}-${topic ?? ""}`}>
      <div className="wp-head">
        <H id={`wp-h-${city ?? ""}-${topic ?? ""}`}>
          <Globe2 size={20} aria-hidden /> From around the web{cityName ? `: ${cityName}` : ""}
        </H>
        {!full && <Link href={more} prefetch={false}>See more</Link>}
      </div>
      <p className="mdp-muted wp-intro">
        From other sites, not from our members. Each links to the original.
      </p>
      {full && (
        <div className="mdp-chips wp-topics" role="group" aria-label="Topic">
          <button type="button" className={"mdp-chip" + (!topic ? " mdp-on" : "")} aria-pressed={!topic} onClick={() => setTopic(null)}>All</button>
          {WEB_TOPIC_LABELS.map(([slug, label]) => (
            <button key={slug} type="button" className={"mdp-chip" + (topic === slug ? " mdp-on" : "")} aria-pressed={topic === slug} onClick={() => setTopic(slug)}>{label}</button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="wp-error">{error} <Button size="sm" onClick={() => load(null)}>Try again</Button></p>}
      {items === null && full && <div className="mdp-skeleton-page" role="status" aria-busy="true" aria-label="Loading" />}
      {items !== null && full && !shown.length && !error && <p className="mdp-muted">Nothing here right now. New posts come in every few hours.</p>}
      <div className="wp-list">
        {shown.map((p) => <WebPostCard key={p.id} post={p} signedIn={signedIn} city={city} onHide={hide} headingLevel={headingLevel} />)}
      </div>
      {full && next && <Button onClick={() => load(next)} disabled={busy}>Show more</Button>}
    </section>
  );
}
