"use client";
/* Authenticated no-store media must bypass image optimization caches. */
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { EURO_PATTERN, centsToEuro, euroError, euroToCents } from "@/lib/euro-input";
import type {
  Post,
  Account,
  Attachment,
  CreatorProfile,
  Act,
} from "@/lib/types";
import "./account/account.css";
/** Creators also choose who can read a post and its public preview; for everyone else a post is simply public. */
export function Composer({ act, initial, creator = true }: { act: Act; initial?: Post; creator?: boolean }) {
  const [media, setMedia] = useState<string[]>(
      initial?.media?.map((m: Attachment) => m.id) ?? [],
    ),
    [error, setError] = useState("");
  return (
    <section className="ui-card acc-section" aria-labelledby="acc-composer">
      <h2 id="acc-composer">{initial ? "Edit post" : "Create post"}</h2>
      <p className="acc-hint">{creator ? "Share something special with your followers and subscribers." : "Everyone on Meet-Date-Party can see your post."}</p>
      <form
        className="acc-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          await act("posts", {
            id: initial?.id,
            body: f.get("body"),
            preview: creator ? f.get("preview") : String(f.get("body")).trim().slice(0, 280),
            visibility: creator ? f.get("visibility") : "PUBLIC",
            published: f.get("published") === "on",
            mediaIds: media,
            consent: f.get("consent") === "on",
            explicit: f.get("explicit") === "on",
          });
        }}
      >
        <label className="acc-field">
          Post
          <textarea
            name="body"
            required
            maxLength={10000}
            placeholder="What do you want to share?"
            defaultValue={initial?.body ?? ""}
          />
        </label>
        {creator && <div className="acc-grid-2">
          <label className="acc-field">
            <span>
              Public preview <small>Shown to everyone, up to 280 characters.</small>
            </span>
            <input
              name="preview"
              required
              maxLength={280}
              defaultValue={initial?.preview ?? ""}
            />
          </label>
          <label className="acc-field">
            <span>
              Visibility <small>Who can read the full post.</small>
            </span>
            <select
              name="visibility"
              defaultValue={initial?.visibility ?? "PUBLIC"}
            >
              <option value="PUBLIC">Public</option>
              <option value="SUBSCRIBERS">Subscribers only</option>
            </select>
          </label>
        </div>}
        <label className="acc-field acc-dropzone">
          <span>
            Photos and videos <small>JPEG, PNG, WebP, MP4 or WebM.</small>
          </span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            onChange={async (e) => {
              try {
                for (const file of Array.from(e.target.files ?? [])) {
                  const f = new FormData();
                  f.set("file", file);
                  f.set("purpose", "post");
                  const r = await fetch("/api/uploads", {
                    method: "POST",
                    body: f,
                  });
                  const data = await r.json();
                  if (!r.ok) throw Error(data.error);
                  setMedia((m) => [...m, data.id]);
                }
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          />
        </label>
        {media.length > 0 && (
          <div className="acc-attachments" aria-live="polite">
            <small>{media.length} {media.length === 1 ? "attachment" : "attachments"} uploaded</small>
            {media.map((m) => (
              <button
                type="button"
                className="ui-btn ui-btn--secondary ui-btn--sm"
                key={m}
                onClick={() => setMedia((v) => v.filter((id) => id !== m))}
              >
                Remove attachment {media.indexOf(m) + 1}
              </button>
            ))}
          </div>
        )}
        <div className="acc-toggles">
          <label className="acc-check">
            <input
              type="checkbox"
              name="published"
              defaultChecked={initial?.published ?? true}
            />
            <span>
              Publish immediately <small>Uncheck to save a draft.</small>
            </span>
          </label>
          {creator && <label className="acc-check">
            <input
              type="checkbox"
              name="explicit"
              defaultChecked={initial?.explicit ?? false}
            />
            <span>
              Mark as 18+ (explicit)
              <small>
                18+ posts are free: they cannot be subscribers-only, pay-per-view, tier-gated or tipped, and
                viewers must sign in and confirm they are 18+.
              </small>
            </span>
          </label>}
          <label className="acc-check">
            <input type="checkbox" name="consent" required />
            <span>I own this content and have consent from everyone depicted.</span>
          </label>
        </div>
        {error && <p role="alert" className="acc-error">{error}</p>}
        <div className="acc-row">
          <button type="submit" className="ui-btn ui-btn--primary ui-btn--lg">Save post</button>
        </div>
      </form>
    </section>
  );
}

export async function upload(file: File, purpose: string) {
  const f = new FormData();
  f.set("file", file);
  f.set("purpose", purpose);
  const r = await fetch("/api/uploads", { method: "POST", body: f });
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data.id as string;
}
export function SettingsForm({ me, act }: { me: Account; act: Act }) {
  const [avatar, setAvatar] = useState<string | null>(me.avatarId),
    [error, setError] = useState("");
  return (
    <form
      className="acc-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        await act("settings", {
          name: f.get("name"),
          username: f.get("username"),
          avatarId: avatar,
          emailNotifications: f.get("emailNotifications") === "on",
          allowMessages: f.get("allowMessages") === "on",
          privateProfile: f.get("privateProfile") === "on",
        });
      }}
    >
      <div className="acc-avatar-row">
        {avatar ? (
          <img
            className="acc-avatar-preview"
            alt="Avatar preview"
            src={"/api/media/" + avatar}
          />
        ) : (
          <span className="acc-avatar-preview acc-avatar-empty" aria-hidden="true">
            {me.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <label className="acc-field">
          Profile picture
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              try {
                if (e.target.files?.[0])
                  setAvatar(await upload(e.target.files[0], "avatar"));
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          />
        </label>
        {avatar && (
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => setAvatar(null)}>
            Remove avatar
          </button>
        )}
      </div>
      <div className="acc-grid-2">
        <label className="acc-field">
          Display name
          <input name="name" defaultValue={me.name} required autoComplete="name" />
        </label>
        <label className="acc-field">
          Username
          <input name="username" defaultValue={me.username} required autoComplete="username" />
        </label>
      </div>
      <div className="acc-toggles">
        {["emailNotifications", "allowMessages", "privateProfile"].map((n) => (
          <label className="acc-check" key={n}>
            <input
              type="checkbox"
              name={n}
              defaultChecked={
                me.settings?.[n as keyof NonNullable<Account["settings"]>] ??
                n !== "privateProfile"
              }
            />
            <span>
              {n === "emailNotifications"
                ? "Email notifications"
                : n === "allowMessages"
                  ? "Allow direct messages"
                  : "Private profile"}
              <small>
                {n === "emailNotifications"
                  ? "Get emails about messages and activity."
                  : n === "allowMessages"
                    ? "Let people start a conversation with you."
                    : "Only approved people see your profile."}
              </small>
            </span>
          </label>
        ))}
      </div>
      {error && <p role="alert" className="acc-error">{error}</p>}
      <div className="acc-row">
        <button type="submit" className="ui-btn ui-btn--primary">Save settings</button>
      </div>
    </form>
  );
}

export function CreatorSettings({
  profile,
  act,
}: {
  profile: Partial<CreatorProfile>;
  act: Act;
}) {
  const [cover, setCover] = useState<string | null>(profile.coverId ?? null),
    [error, setError] = useState("");
  return (
    <form
      className="acc-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const price = String(f.get("price") ?? "");
        const priceError = euroError(price, { min: 0, max: 100_000 });
        if (priceError) return setError(priceError);
        setError("");
        await act("creator/profile", {
          bio: f.get("bio"),
          category: f.get("category"),
          location: f.get("location"),
          website: f.get("website"),
          monthlyPriceCents: euroToCents(price),
          coverId: cover,
          consent: f.get("consent") === "on",
        });
      }}
    >
      {cover && <img className="acc-cover-preview" alt="Cover preview" src={"/api/media/" + cover} />}
      <label className="acc-field">
        Cover image
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            try {
              if (e.target.files?.[0])
                setCover(await upload(e.target.files[0], "cover"));
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        />
      </label>
      <label className="acc-field">
        Biography
        <textarea
          name="bio"
          defaultValue={profile.bio ?? ""}
          maxLength={1500}
        />
      </label>
      <div className="acc-grid-2">
        <label className="acc-field">
          Category
          <select name="category" defaultValue={profile.category}>
            {[
              "Art & design",
              "Photography",
              "Music",
              "Wellness",
              "Food",
              "Lifestyle",
            ].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="acc-field">
          Location
          <input name="location" defaultValue={profile.location ?? ""} />
        </label>
        <label className="acc-field">
          Website
          <input name="website" type="url" defaultValue={profile.website ?? ""} />
        </label>
        <label className="acc-field">
          <span>
            Monthly price <small>In euros, for example 4.99 (0 to 1000.00).</small>
          </span>
          <input
            name="price"
            type="text"
            inputMode="decimal"
            pattern={EURO_PATTERN}
            title="Euros with at most 2 decimals, for example 4.99"
            placeholder="4.99"
            defaultValue={centsToEuro(profile.monthlyPriceCents ?? 1000)}
            required
          />
        </label>
      </div>
      <label className="acc-check">
        <input name="consent" type="checkbox" required />
        <span>I confirm I am an adult and have rights and consent to publish my content.</span>
      </label>
      <p className="acc-status">
        Verification status: {(profile.verification ?? "NOT_SUBMITTED").replaceAll("_", " ").toLowerCase()}.
        Creators who passed the 18+ check are approved automatically unless manual review is switched on.
      </p>
      {error && <p role="alert" className="acc-error">{error}</p>}
      <div className="acc-row">
        <button type="submit" className="ui-btn ui-btn--primary">Save creator profile</button>
      </div>
    </form>
  );
}
