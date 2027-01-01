"use client";
import "./stories.css";
import { ChevronLeft, ChevronRight, Pause, Play, Plus, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
// Stories: bar (self + followed users), composer (text or photo/video), and a full-screen viewer with progress
// bars and keyboard navigation. Stories expire after 24 hours.
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { api } from "@/lib/client";
import { ErrorBox, type UserCard, ago, useAction, useApi } from "./soc-ui";
import { useConfirm } from "@/components/ui/confirm-dialog";

type Story = { id: string; text: string; background: string; hasMedia: boolean; mime: string | null; expiresAt: string; createdAt: string; seen: boolean };
type Group = { author: UserCard; stories: Story[]; unseen: number; isMe: boolean };
const BACKGROUNDS = ["#e4004f", "#2563eb", "#9b51e0", "#0f0f17", "#16a34a", "#c2410c"];
const DURATION = 5000;

export function StoriesBar({ me }: { me: UserCard | { id: string; name: string; avatarId?: string | null } | null }) {
  const { data, error, reload, loading } = useApi<{ items: Group[] }>(me ? "stories" : null);
  const [open, setOpen] = useState<number | null>(null);
  const [composing, setComposing] = useState(false);
  if (!me) return null;
  const groups = data?.items ?? [];
  const mine = groups.find((g) => g.isMe);
  return (
    <section className="soc-stories" id="stories" aria-label="Stories">
      <button type="button" className="soc-story-tile soc-story-new" onClick={() => setComposing(true)}>
        <span className="soc-story-plus" aria-hidden="true">
          <Plus size={22} />
        </span>
        <span>Create story</span>
      </button>
      {groups.map((g, i) => (
        <button type="button" key={g.author.id} className={"soc-story-tile" + (g.unseen ? " soc-unseen" : "")} onClick={() => setOpen(i)} aria-label={`${g.isMe ? "Your story" : g.author.name}${g.unseen ? `, ${g.unseen} new` : ""}`}>
          <span className="soc-story-preview" style={{ background: g.stories.at(-1)?.background }} aria-hidden="true">
            {g.stories.slice(-1).map(story => story.hasMedia && story.mime?.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={story.id} src={`/api/stories/${story.id}/media`} alt={story.text || "Story photo"} />
            ) : story.text.slice(0, 40) || "Video")}
          </span>
          <span className="soc-story-avatar">
            <Avatar user={g.author} />
          </span>
          <span className="soc-story-name">{g.isMe ? "Your story" : g.author.name}</span>
        </button>
      ))}
      {loading && <p role="status">Loading stories…</p>}
      {!loading && !error && groups.length === 0 && !mine && 
        <p className="soc-story-empty">
          <strong>Share a moment</strong>
          Photos, videos and short texts from you and people you follow stay here for 24 hours.
        </p>
      }
      {error && <ErrorBox error={error} onRetry={reload} />}
      {composing && (
        <StoryComposer
          onClose={(posted) => {
            setComposing(false);
            if (posted) reload();
          }}
        />
      )}
      {open !== null && groups[open] && (
        <StoryViewer
          groups={groups}
          start={open}
          onClose={() => {
            setOpen(null);
            reload();
          }}
        />
      )}
    </section>
  );
}

function StoryComposer({ onClose }: { onClose: (posted: boolean) => void }) {
  const [text, setText] = useState(""),
    [bg, setBg] = useState(BACKGROUNDS[0]),
    [file, setFile] = useState<File | null>(null),
    [uploading, setUploading] = useState(false),
    [upErr, setUpErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  const act = useAction();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setUpErr("");
    let mediaId: string | null = null;
    if (file) {
      setUploading(true);
      try {
        const fd = new FormData();
        fd.set("file", file);
        fd.set("purpose", "message"); // "post" uploads are creator-only in the legacy route; stories use "message"
        const r = await fetch("/api/uploads", { method: "POST", body: fd });
        const v = await r.json();
        if (!r.ok) throw Error(v.error);
        mediaId = v.id;
      } catch (err) {
        setUpErr((err as Error).message || "Upload failed.");
        setUploading(false);
        return;
      }
      setUploading(false);
    }
    if (await act.run("stories", { text, background: bg, mediaId })) onClose(true);
  }
  return (
    <Modal open title="Create a story" onClose={() => onClose(false)}>
      <form className="soc-modal-card mdp-form story-editor" onSubmit={submit}>
        <strong>Followers · 24 hours</strong>
        <div className="soc-story-compose" style={{ background: bg }}>
          {file && preview && (file.type.startsWith("video/") ?
            <video src={preview} controls playsInline /> :
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Selected story photo" />)}
          <label className="soc-sr" htmlFor="story-text">
            Story text
          </label>
          <textarea data-autofocus id="story-text" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={file ? "Add a caption" : "Write a story"} />
        </div>
        <input hidden ref={input} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={e => {
          const selected = e.target.files?.[0];
          if (!selected) return;
          e.target.value = "";
          if (selected.size > 10 * 1024 * 1024) return setUpErr("Choose a file up to 10 MB.");
          setUpErr("");
          setPreview(URL.createObjectURL(selected));
          setFile(selected);
        }} />
        <div className="soc-row">
          <button type="button" className="mdp-btn" onClick={() => input.current?.click()}>{file ? "Replace" : "Add photo or video"}</button>
          {file ? <button type="button" className="mdp-btn" onClick={() => {setPreview(""); setFile(null); setUpErr("");}}>Remove</button> : "Up to 10 MB"}
        </div>
        <div className="soc-row" role="group" aria-label="Background colour">
          {BACKGROUNDS.map((c) => (
            <button key={c} type="button" className="soc-swatch" style={{ background: c }} aria-pressed={bg === c} aria-label={`Background ${c}`} onClick={() => setBg(c)} />
          ))}
        </div>
        <p className="mdp-muted soc-small">Only share content you have the right and consent to share.</p>
        <ErrorBox error={upErr || act.error} />
        <div className="soc-row story-actions">
          <button type="button" className="mdp-btn" onClick={() => onClose(false)}>
            Cancel
          </button>
          <button className="mdp-btn mdp-primary" disabled={act.busy || uploading || (!text.trim() && !file)}>
            {uploading ? "Uploading…" : act.busy ? "Sharing…" : "Share story"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function StoryViewer({ groups, start, onClose }: { groups: Group[]; start: number; onClose: () => void }) {
  const askConfirm = useConfirm();
  const [gi, setGi] = useState(start),
    [si, setSi] = useState(() => Math.max(0, groups[start].stories.findIndex((s) => !s.seen))),
    [progress, setProgress] = useState(0),
    [paused, setPaused] = useState(false),
    [viewers, setViewers] = useState<{ user: UserCard; at: string }[] | null>(null);
  const g = groups[gi];
  const s = g?.stories[si];
  const video = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const [viewerError, setViewerError] = useState("");
  const [loadingViewers, setLoadingViewers] = useState(false);

  const next = useCallback(() => {
    request.current++;
    setLoadingViewers(false);
    setViewerError("");
    setViewers(null);
    setProgress(0);
    if (si + 1 < g.stories.length) setSi(si + 1);
    else if (gi + 1 < groups.length) {
      setGi(gi + 1);
      setSi(0);
    } else onClose();
  }, [si, gi, g, groups.length, onClose]);
  const prev = useCallback(() => {
    request.current++;
    setLoadingViewers(false);
    setViewerError("");
    setViewers(null);
    setProgress(0);
    if (si > 0) setSi(si - 1);
    else if (gi > 0) {
      setGi(gi - 1);
      setSi(groups[gi - 1].stories.length - 1);
    }
  }, [si, gi, groups]);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    if (paused) player.pause();
    else void player.play().catch(() => {
      if (video.current === player && player.paused) setPaused(true);
    });
  }, [paused, s]);

  useEffect(() => {
    const viewer = dialog.current;
    if (!viewer) return;
    viewer.showModal();
    return () => viewer.close();
  }, []);
  useEffect(() => {
    if (s && !g.isMe) api(`stories/${s.id}/view`, {}).catch(() => {});
  }, [s, g]);
  useEffect(() => {
    if (paused || !s || (s.hasMedia && s.mime?.startsWith("video/"))) return;
    const t0 = Date.now() - progress * DURATION;
    const t = setInterval(() => {
      const p = (Date.now() - t0) / DURATION;
      if (p >= 1) next();
      else setProgress(p);
    }, 50);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, s, next]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!dialog.current?.contains(e.target as Node) || e.target instanceof HTMLVideoElement) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [next, prev]);

  if (!s) return null;
  return (
    <dialog ref={dialog} className="soc-modal soc-viewer" onCancel={(event) => { event.preventDefault(); onClose(); }} aria-label={`Story by ${g.author.name}`}>
      <div className="soc-viewer-card" style={{ background: s.background }}>
        <div className="soc-bars" aria-hidden="true">
          {g.stories.map((x, i) => (
            <span key={x.id}>
              <i style={{ width: `${i < si ? 100 : i === si ? progress * 100 : 0}%` }} />
            </span>
          ))}
        </div>
        <header className="soc-viewer-head">
          <Avatar user={g.author} />
          <strong>{g.isMe ? "Your story" : g.author.name}</strong>
          <span>{ago(s.createdAt)}</span>
          <button type="button" className="soc-icon" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"}>
            {paused ? <Play size={20} aria-hidden /> : <Pause size={20} aria-hidden />}
          </button>
          <button type="button" className="soc-icon" onClick={onClose} aria-label="Close stories">
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="soc-viewer-body">
          {s.hasMedia &&
            (s.mime?.startsWith("video/") ? (
              <video key={s.id} ref={video} src={`/api/stories/${s.id}/media`} playsInline controls
                onPlay={() => setPaused(false)}
                onPause={e => { if (!e.currentTarget.ended) setPaused(true); }}
                onTimeUpdate={e => {
                  const player = e.currentTarget;
                  if (player.duration) setProgress(player.currentTime / player.duration);
                }}
                onEnded={next}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/stories/${s.id}/media`} alt={s.text || "Story image"} />
            ))}
          {s.text && <p className="soc-viewer-text">{s.text}</p>}
        </div>
        <button type="button" className="soc-nav soc-nav-prev" onClick={prev} aria-label="Previous story">
          <ChevronLeft size={24} aria-hidden />
        </button>
        <button type="button" className="soc-nav soc-nav-next" onClick={next} aria-label="Next story">
          <ChevronRight size={24} aria-hidden />
        </button>
        {g.isMe && (
          <footer className="soc-viewer-foot">
            {viewerError && <p role="alert">{viewerError}</p>}
            {viewers === null ? (
              <button
                type="button"
                className="mdp-btn"
                onClick={async () => {
                  setPaused(true);
                  setViewerError("");
                  const current = ++request.current;
                  setLoadingViewers(true);
                  try {
                    const response = await api<{ items: { user: UserCard; at: string }[] }>(`stories/${s.id}/viewers`);
                    if (current === request.current) setViewers(response.items);
                  } catch {
                    if (current === request.current) setViewerError("Could not load viewers. Try again.");
                  } finally {
                    if (current === request.current) setLoadingViewers(false);
                  }
                }}
                disabled={loadingViewers}
              >
                {loadingViewers ? "Loading…" : "Seen by…"}
              </button>
            ) : (
              <div className="soc-viewers">
                <strong>{viewers.length} viewer{viewers.length === 1 ? "" : "s"}</strong>
                {viewers.map((v) => (
                  <div key={v.user.id} className="soc-row">
                    <Avatar user={v.user} /> {v.user.name} <span className="mdp-muted">{ago(v.at)}</span>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              className="mdp-btn soc-danger"
              onClick={async () => {
                setPaused(true);
                if (await askConfirm({ title: "Delete this story?", message: "It disappears for everyone straight away.", confirmLabel: "Delete story", danger: true })) {
                  try {
                    await api(`stories/${s.id}/delete`, {});
                    onClose();
                  } catch {
                    setViewerError("Could not delete the story. Try again.");
                  }
                }
              }}
            >
              Delete
            </button>
          </footer>
        )}
      </div>
    </dialog>
  );
}
