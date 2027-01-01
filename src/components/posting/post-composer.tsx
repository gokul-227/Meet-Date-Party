"use client";
/* Local previews are blob: addresses and member media is no-store, so next/image does not apply. */
/* eslint-disable @next/next/no-img-element */
// Writing a post: one box that already looks like the finished post, then the live post with what to do next.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Globe2, ImagePlus, LoaderCircle, Lock, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { api } from "@/lib/client";
import { celebrate } from "@/lib/celebrate";
import type { Account, Post } from "@/lib/types";
import "./posting.css";

type Shot = { key: string; id?: string; url: string; video: boolean; error?: string };
type Done = { body: string; shot?: Shot; draft: boolean; members: boolean };
const DRAFT = "mdp-post-draft";
const MAX_MEDIA = 8;
/** Short posts without a picture are shown large on a colour, here and in the feed. */
export const isShort = (text: string) => !!text.trim() && text.length < 90;
export const toneOf = (text: string) => [...text].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5;
const kept = () => {
  try {
    return sessionStorage.getItem(DRAFT) ?? "";
  } catch {
    return "";
  }
};

/** Creators also choose who can read a post and its public preview; for everyone else a post is simply public. */
export function PostComposer({ me, initial, creator, onDone }: { me: Account; initial?: Post; creator: boolean; onDone?: () => void }) {
  const [body, setBody] = useState(() => initial?.body ?? kept());
  const [preview, setPreview] = useState(initial?.preview ?? "");
  const [members, setMembers] = useState(initial?.visibility === "SUBSCRIBERS");
  const [adult, setAdult] = useState(initial?.explicit ?? false);
  const [owned, setOwned] = useState(false);
  const [shots, setShots] = useState<Shot[]>(
    () => initial?.media?.map((m) => ({ key: m.id, id: m.id, url: "/api/media/" + m.id, video: m.mime.startsWith("video/") })) ?? [],
  );
  const [busy, setBusy] = useState<"" | "post" | "draft">("");
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [over, setOver] = useState(false);
  const counter = useRef(0);
  const card = useRef<HTMLDivElement>(null);
  const first = me.name.split(" ")[0];
  const uploading = shots.some((s) => !s.id && !s.error);
  const ready = shots.filter((s) => s.id);
  const colour = isShort(body) && !shots.length;

  useEffect(() => {
    if (initial) return;
    try {
      if (body) sessionStorage.setItem(DRAFT, body);
      else sessionStorage.removeItem(DRAFT);
    } catch {
      /* Private mode: the text stays in the box only. */
    }
  }, [body, initial]);
  useEffect(() => {
    if (!done) return;
    window.scrollTo({ top: 0 }); // On a phone the button that got here sits far below the result.
    if (!done.draft) celebrate(card.current);
  }, [done]);

  async function add(files: File[]) {
    const room = MAX_MEDIA - shots.length;
    setError(files.length > room ? `A post holds up to ${MAX_MEDIA} photos and videos.` : "");
    await Promise.all(
      files.slice(0, room).map(async (file) => {
        const key = `new-${++counter.current}`;
        setShots((s) => [...s, { key, url: URL.createObjectURL(file), video: file.type.startsWith("video/") }]);
        const form = new FormData();
        form.set("file", file);
        form.set("purpose", "post");
        try {
          const r = await fetch("/api/uploads", { method: "POST", body: form });
          const data = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(data.error || "This file could not be uploaded.");
          setShots((s) => s.map((x) => (x.key === key ? { ...x, id: data.id } : x)));
        } catch (e) {
          setShots((s) => s.map((x) => (x.key === key ? { ...x, error: (e as Error).message } : x)));
        }
      }),
    );
  }

  async function save(published: boolean) {
    setError("");
    if (!body.trim()) return setError("Write a few words first.");
    if (ready.length && !owned) return setError("Confirm that the photos and videos are yours to share.");
    if (members && !preview.trim()) return setError("Add the short text that everyone can see.");
    setBusy(published ? "post" : "draft");
    try {
      await api("posts", {
        id: initial?.id,
        body,
        preview: members ? preview : body.trim().slice(0, 280),
        visibility: members ? "SUBSCRIBERS" : "PUBLIC",
        published,
        mediaIds: ready.map((s) => s.id),
        consent: true,
        explicit: adult,
      });
      if (initial) return onDone?.();
      setDone({ body, shot: ready[0], draft: !published, members });
      setBody("");
      setShots([]);
      setPreview("");
      setOwned(false);
      setAdult(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (done)
    return (
      <div className="pst" ref={card}>
        <section className="pst-done" aria-labelledby="pst-done" role="status">
          <span className="pst-done__tick" aria-hidden="true">
            <Check size={34} strokeWidth={3} />
          </span>
          <h1 id="pst-done">{done.draft ? "Draft saved" : "Your post is live"}</h1>
          <p>{done.draft ? "Only you can see it. Finish it any time." : done.members ? "Your subscribers can read it now." : "Everyone can see it now."}</p>
          <div className={"pst-done__post" + (done.shot ? " has-photo" : "")} data-tone={toneOf(done.body)}>
            {done.shot && (done.shot.video ? <video src={done.shot.url} muted playsInline /> : <img src={done.shot.url} alt="" />)}
            <p>{done.body.length > 180 ? done.body.slice(0, 180) + "…" : done.body}</p>
          </div>
          <div className="pst-done__go">
            <Link className="mdp-btn mdp-primary" href="/creator/posts">
              {done.draft ? "Open your drafts" : "See your post"}
            </Link>
            <button type="button" className="mdp-btn" onClick={() => setDone(null)}>
              Write another
            </button>
          </div>
        </section>
      </div>
    );

  return (
    <div className="pst" ref={card}>
      {!initial && <h1 className="pst-title">What’s new, {first}?</h1>}
      <form
        className={"pst-card" + (over ? " is-over" : "")}
        aria-label={initial ? "Edit post" : "New post"}
        onSubmit={(e) => {
          e.preventDefault();
          void save(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void add([...e.dataTransfer.files]);
        }}
        onPaste={(e) => {
          if (e.clipboardData.files.length) void add([...e.clipboardData.files]);
        }}
      >
        <div className="pst-who">
          <Avatar user={me} />
          <strong>{me.name}</strong>
          {creator ? (
            <fieldset className="pst-aud">
              <legend className="sr-only">Who can read it</legend>
              <label>
                <input type="radio" name="audience" checked={!members} onChange={() => setMembers(false)} />
                <span>
                  <Globe2 size={17} aria-hidden="true" /> Everyone
                </span>
              </label>
              <label>
                <input type="radio" name="audience" checked={members} onChange={() => setMembers(true)} />
                <span>
                  <Lock size={17} aria-hidden="true" /> Subscribers
                </span>
              </label>
            </fieldset>
          ) : (
            <span className="pst-public">
              <Globe2 size={17} aria-hidden="true" /> Everyone can see it
            </span>
          )}
        </div>
        <textarea
          aria-label="Post text"
          className={colour ? "is-colour" : undefined}
          data-tone={colour ? toneOf(body) : undefined}
          maxLength={10000}
          rows={colour ? 4 : 6}
          placeholder="What do you want to share?"
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setError("");
          }}
        />
        {shots.length > 0 && (
          <ul className="pst-shots" data-n={Math.min(shots.length, 3)}>
            {shots.map((s, i) => (
              <li key={s.key} className={s.error ? "has-error" : undefined}>
                {s.video ? <video src={s.url} muted playsInline preload="metadata" aria-label={`Video ${i + 1}`} /> : <img src={s.url} alt={`Photo ${i + 1}`} />}
                {!s.id && !s.error && (
                  <span className="pst-wait" role="status">
                    <LoaderCircle size={28} aria-hidden="true" /> Uploading
                  </span>
                )}
                {s.error && (
                  <span className="pst-wait" role="alert">
                    {s.error}
                  </span>
                )}
                <button type="button" aria-label={`Remove ${s.video ? "video" : "photo"} ${i + 1}`} onClick={() => setShots((v) => v.filter((x) => x.key !== s.key))}>
                  <X size={20} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className={"pst-add" + (shots.length ? " is-small" : "")}>
          <ImagePlus size={26} aria-hidden="true" />
          <span>{shots.length ? "Add more" : "Add photos or a video"}</span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              void add(files);
            }}
          />
        </label>
        {members && (
          <label className="pst-teaser">
            <span>Public preview</span>
            <input maxLength={280} value={preview} placeholder="One line that makes people curious" onChange={(e) => setPreview(e.target.value)} />
          </label>
        )}
        {creator && (
          <label className="pst-check">
            <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
            <span>
              This is 18+ <small>Shown only to signed-in adults who confirm their age. It cannot be sold or tipped.</small>
            </span>
          </label>
        )}
        {ready.length > 0 && (
          <label className="pst-check">
            <input type="checkbox" checked={owned} onChange={(e) => setOwned(e.target.checked)} />
            <span>I own this content and have consent from everyone depicted.</span>
          </label>
        )}
        {error && (
          <p role="alert" className="pst-error">
            {error}
          </p>
        )}
        <div className="pst-foot">
          <button type="button" className="mdp-btn" disabled={!!busy || uploading} onClick={() => void save(false)}>
            {busy === "draft" ? "Saving…" : initial?.published ? "Move to drafts" : "Save draft"}
          </button>
          <button type="submit" className="mdp-btn mdp-primary" disabled={!!busy || uploading}>
            {busy === "post" ? "Posting…" : initial?.published ? "Save changes" : "Post"}
          </button>
        </div>
        {!ready.length && <small className="pst-own">Only post words that are yours to share.</small>}
      </form>
    </div>
  );
}
