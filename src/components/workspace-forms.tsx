"use client";
/* Authenticated no-store media must bypass image optimization caches. */
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { EURO_PATTERN, centsToEuro, euroError, euroToCents } from "@/lib/euro-input";
import type {
  Account,
  CreatorProfile,
  Act,
} from "@/lib/types";
import "./account/account.css";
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
