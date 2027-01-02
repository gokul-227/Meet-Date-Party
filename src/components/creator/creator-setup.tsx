"use client";
/* The cover is authenticated no-store media, so it bypasses image optimization caches. */
/* eslint-disable @next/next/no-img-element */
// Become a creator / Creator profile: three short steps with a live preview of the public page, then a result that leads on.
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Camera, CheckCircle2, Leaf, MapPin, Music, Palette, PenSquare, Sparkles, Trash2, UtensilsCrossed, UserRound } from "lucide-react";
import { EURO_PATTERN, centsToEuro, euroError, euroToCents } from "@/lib/euro-input";
import type { Account, Act, CreatorProfile } from "@/lib/types";
import { Avatar, Button } from "../ui";
import { upload } from "../workspace-forms";
import { ToolHead } from "./tool-head";
import "./creator-setup.css";

const CATEGORIES = [
  ["Art & design", Palette],
  ["Photography", Camera],
  ["Music", Music],
  ["Wellness", Leaf],
  ["Food", UtensilsCrossed],
  ["Lifestyle", Sparkles],
] as const;

export function CreatorSetup({ me, profile, act }: { me: Account | null; profile?: Partial<CreatorProfile> | null; act: Act }) {
  const existing = !!profile;
  const [cover, setCover] = useState<string | null>(profile?.coverId ?? null);
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [category, setCategory] = useState<string>(profile?.category ?? "Art & design");
  const [location, setLocation] = useState(profile?.location ?? "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"" | "created" | "updated">("");
  const verification = profile?.verification ?? "NOT_SUBMITTED";
  const live = verification === "APPROVED";
  const result = useRef<HTMLElement>(null);
  useEffect(() => {
    if (done) result.current?.scrollIntoView({ block: "center" }); // The result sits above the form, which was scrolled past.
  }, [done]);
  const Icon = CATEGORIES.find(([name]) => name === category)?.[1] ?? Sparkles;

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const price = String(f.get("price") ?? "");
    const priceError = euroError(price, { min: 0, max: 100_000 });
    if (priceError) return setError(priceError);
    setError("");
    const ok = await act("creator/profile", {
      bio,
      category,
      location,
      website: f.get("website"),
      monthlyPriceCents: euroToCents(price),
      coverId: cover,
      consent: f.get("consent") === "on",
    });
    if (ok) setDone(existing ? "updated" : "created");
  }

  return (
    <div className="cs">
      <ToolHead
        icon={<Sparkles size={22} />}
        title={existing ? "Creator profile" : "Become a creator"}
        sub={existing ? "What people see on your public page." : "Your own public page with followers. You do not need it to post."}
      />

      {done && (
        <section className="cs-done" role="status" ref={result}>
          <CheckCircle2 size={28} aria-hidden="true" />
          <div>
            <h2>{done === "updated" ? "Your page is updated" : live ? "Your page is live" : "Your page is saved"}</h2>
            <p>{live ? "Anyone can open it and follow you." : "It becomes public once it is approved. You will get a notification."}</p>
          </div>
          <div className="cs-done__go">
            {me && (
              <Button variant="primary" href={"/" + me.username} icon={<UserRound size={18} />}>
                Open your page
              </Button>
            )}
            <Button variant="secondary" href="/creator/posts/new" icon={<PenSquare size={18} />}>
              Write a post
            </Button>
          </div>
        </section>
      )}

      <div className="cs-grid">
        <aside className="cs-preview" aria-label="Preview of your public page">
          <p className="cs-preview__label">Preview</p>
          <div className="cs-card">
            <div className="cs-card__cover">
              {cover ? <img alt="Your cover picture" src={"/api/media/" + cover} /> : <span className="cs-card__blank" aria-hidden="true" />}
            </div>
            <div className="cs-card__body">
              {me && <Avatar user={me} size={72} />}
              <strong>{me?.name}</strong>
              {me && <small>@{me.username}</small>}
              <span className="cs-chip">
                <Icon size={16} aria-hidden="true" /> {category}
              </span>
              {location && (
                <span className="cs-where">
                  <MapPin size={16} aria-hidden="true" /> {location}
                </span>
              )}
              <p>{bio || "Your bio shows here."}</p>
            </div>
          </div>
        </aside>

        <form
          className="cs-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          <fieldset className="cs-step">
            <legend>
              <span>1</span> Picture and a few words
            </legend>
            <div className="cs-cover">
              <label className="cs-cover__pick">
                <Camera size={22} aria-hidden="true" />
                <span>{uploading ? "Uploading…" : cover ? "Change cover picture" : "Add a cover picture"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setUploading(true);
                    try {
                      setCover(await upload(file, "cover"));
                      setError("");
                    } catch (err) {
                      setError((err as Error).message);
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
              {cover && (
                <button type="button" className="cs-cover__remove" onClick={() => setCover(null)}>
                  <Trash2 size={18} aria-hidden="true" /> Remove cover
                </button>
              )}
            </div>
            <label className="cs-field">
              <span>
                Biography <small>{bio.length}/1500</small>
              </span>
              <textarea name="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={1500} rows={4} placeholder="What do you make, and what will people see here?" />
            </label>
          </fieldset>

          <fieldset className="cs-step">
            <legend>
              <span>2</span> What you create
            </legend>
            <div className="cs-cats" role="radiogroup" aria-label="Category">
              {CATEGORIES.map(([name, C]) => (
                <label key={name} className="cs-cat">
                  <input type="radio" name="category" value={name} checked={category === name} onChange={() => setCategory(name)} />
                  <C size={22} aria-hidden="true" />
                  <span>{name}</span>
                </label>
              ))}
            </div>
            <div className="cs-two">
              <label className="cs-field">
                <span>Location</span>
                <input name="location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={100} placeholder="City" />
              </label>
              <label className="cs-field">
                <span>
                  Website <small>optional</small>
                </span>
                <input name="website" type="url" defaultValue={profile?.website ?? ""} placeholder="https://" />
              </label>
            </div>
          </fieldset>

          <fieldset className="cs-step">
            <legend>
              <span>3</span> Subscriptions
            </legend>
            <label className="cs-field">
              <span>
                Monthly price <small>In euros, for example 4.99 (0 to 1000.00). 0 means free.</small>
              </span>
              <input
                name="price"
                type="text"
                inputMode="decimal"
                pattern={EURO_PATTERN}
                title="Euros with at most 2 decimals, for example 4.99"
                placeholder="4.99"
                defaultValue={centsToEuro(profile?.monthlyPriceCents ?? 1000)}
                required
              />
            </label>
            <label className="cs-check">
              <input name="consent" type="checkbox" required />
              <span>I confirm I am an adult and have rights and consent to publish my content.</span>
            </label>
          </fieldset>

          {error && (
            <p role="alert" className="cs-error">
              {error}
            </p>
          )}
          <div className="cs-actions">
            <Button type="submit" variant="primary" disabled={uploading}>
              {existing ? "Save changes" : "Create my page"}
            </Button>
            {existing && (
              <span className={"cs-status" + (live ? " is-live" : "")}>
                {live && <BadgeCheck size={18} aria-hidden="true" />}
                {live ? "Verified and public" : verification === "PENDING" ? "Waiting for review" : verification === "REJECTED" ? "Not approved yet" : "Not verified yet"}
              </span>
            )}
            {existing && ["NOT_SUBMITTED", "REJECTED"].includes(verification) && (
              <Button variant="soft" icon={<BadgeCheck size={18} />} onClick={() => act("creator/verification", {})}>
                Request verification
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
