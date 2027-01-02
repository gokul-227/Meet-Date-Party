"use client";
/* Authenticated no-store media must bypass image optimization caches. */
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import type {
  Account,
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

