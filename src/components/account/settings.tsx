"use client";
// /settings: profile, notifications, privacy, blocked people, appearance, sign-in & email, billing, data & account.
// Same API calls as before: POST settings (one payload for profile + toggles), GET/POST blocks, auth/resend,
// account export/delete (AccountSection). Nothing here changes what the server does.
/* Avatar preview is authenticated media; skip next/image. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { BadgeCheck, Camera, ChevronRight, CreditCard, Heart, KeyRound, Mail, Settings, ShieldCheck, Sparkles, UserX } from "lucide-react";
import { Avatar, Button, Card, ErrorState, Input, Skeleton, Switch, useConfirm, useToast } from "@/components/ui";
import { ThemeToggle } from "@/components/ui/theme";
import { api } from "@/lib/client";
import type { Account, Act, Identity } from "@/lib/types";
import { upload } from "@/components/workspace-forms";
import { AccountSection } from "./account-deletion";
import { PageHead } from "./pages";
import "./account.css";
import "./settings.css";

function Section({ id, title, hint, children }: { id: string; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <Card as="section" className="acc-section" id={id} aria-labelledby={"set-" + id}>
      <h2 id={"set-" + id}>{title}</h2>
      {hint && <p className="acc-hint">{hint}</p>}
      {children}
    </Card>
  );
}

type Prefs = { name: string; username: string; avatarId: string | null; emailNotifications: boolean; allowMessages: boolean; privateProfile: boolean };
const prefsOf = (me: Account): Prefs => ({
  name: me.name,
  username: me.username,
  avatarId: me.avatarId,
  emailNotifications: me.settings?.emailNotifications ?? true,
  allowMessages: me.settings?.allowMessages ?? true,
  privateProfile: me.settings?.privateProfile ?? false,
});

/** Profile, notification and privacy fields. One `settings` payload as before; a save bar appears when something changed. */
function PreferencesForm({ me, act, blocked }: { me: Account; act: Act; blocked: ReactNode }) {
  const saved = prefsOf(me);
  const [v, setV] = useState<Prefs>(saved);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  const dirty = (Object.keys(saved) as (keyof Prefs)[]).some((k) => saved[k] !== v[k]);
  const set = <K extends keyof Prefs>(k: K, x: Prefs[K]) => setV((p) => ({ ...p, [k]: x }));
  return (
    <form
      className="set-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const r = await act("settings", { ...v, name: v.name.trim(), username: v.username.trim() });
        setBusy(false);
        if (r) toast("Settings saved", "success");
        else setError("Your changes weren't saved. See the message at the top of the page, then try again.");
      }}
    >
      <Section id="profile" title="Profile" hint="How you appear to other people.">
        <div className="set-avatar">
          {v.avatarId ? (
            <img className="set-avatar__img" alt="Your profile picture" src={"/api/media/" + v.avatarId} />
          ) : (
            <Avatar user={{ ...me, avatarId: null }} size={72} />
          )}
          <div className="set-avatar__actions">
            <label className={"ui-btn ui-btn--secondary set-file" + (uploading ? " is-loading" : "")}>
              <Camera size={18} aria-hidden="true" />
              {uploading ? "Uploading…" : v.avatarId ? "Change photo" : "Add photo"}
              <input
                type="file"
                name="avatar"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setUploading(true);
                  setError("");
                  try {
                    set("avatarId", await upload(file, "avatar"));
                  } catch (err) {
                    setError((err as Error).message || "Upload failed. Try a JPEG, PNG or WebP image.");
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            {v.avatarId && (
              <Button variant="ghost" size="sm" onClick={() => set("avatarId", null)}>
                Remove photo
              </Button>
            )}
            <small className="acc-hint">JPEG, PNG or WebP. Saved when you press Save changes.</small>
          </div>
        </div>
        <div className="set-grid">
          <Input label="Display name" name="name" required autoComplete="name" maxLength={80} value={v.name} onChange={(e) => set("name", e.target.value)} />
          <Input
            label="Username"
            name="username"
            required
            autoComplete="username"
            maxLength={40}
            hint={"Your profile link: /" + (v.username.trim() || "username")}
            value={v.username}
            onChange={(e) => set("username", e.target.value)}
          />
        </div>
      </Section>
      <Section id="notifications" title="Notifications" hint="In-app notifications always appear under the bell. Choose what also reaches your inbox.">
        <div className="set-switches">
          <Switch
            label="Email notifications"
            hint="Emails about new messages and activity on your posts."
            name="emailNotifications"
            checked={v.emailNotifications}
            onChange={(e) => set("emailNotifications", e.target.checked)}
          />
        </div>
      </Section>
      <Section id="privacy" title="Privacy & safety" hint="Control who can reach you and who sees your profile.">
        <div className="set-switches">
          <Switch
            label="Allow direct messages"
            hint="Let people start a conversation with you. Existing chats stay."
            name="allowMessages"
            checked={v.allowMessages}
            onChange={(e) => set("allowMessages", e.target.checked)}
          />
          <Switch
            label="Private profile"
            hint="Only approved people see your profile."
            name="privateProfile"
            checked={v.privateProfile}
            onChange={(e) => set("privateProfile", e.target.checked)}
          />
        </div>
        {blocked}
        <p className="set-safety-link">
          <ShieldCheck size={18} aria-hidden="true" /> Dating has its own safety tools. <Link href="/dating/safety">Open the safety center</Link>
        </p>
      </Section>
      {error && (
        <p role="alert" className="acc-error set-form__error">
          {error}
        </p>
      )}
      <div className={"set-savebar" + (dirty ? " is-dirty" : "")} aria-live="polite">
        <span>{dirty ? "You have unsaved changes." : "All changes saved."}</span>
        {dirty && (
          <Button variant="ghost" onClick={() => setV(saved)} disabled={busy}>
            Discard
          </Button>
        )}
        <Button type="submit" variant="primary" loading={busy} disabled={!dirty || uploading}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

/** Blocked people (GET/POST /api/blocks, the same list Go Together and Dating use). */
function BlockedPeople() {
  const ask = useConfirm();
  const toast = useToast();
  const [rows, setRows] = useState<{ user: Identity }[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    api<{ items: { user: Identity }[] }>("blocks")
      .then((d) => live && (setRows(d.items), setError("")))
      .catch((e) => live && setError((e as Error).message || "Couldn't load your blocked list."));
    return () => {
      live = false;
    };
  }, [tick]);
  return (
    <div className="set-blocked" aria-labelledby="set-blocked-title">
      <h3 id="set-blocked-title">
        <UserX size={18} aria-hidden="true" /> Blocked people
      </h3>
      <p className="acc-hint">
        Blocked people can&apos;t message you or see you in Go Together, chats, outings or Dating, and their conversations are hidden from your inbox. Block
        someone from their profile or chat menu.
      </p>
      {error ? (
        <ErrorState title="Couldn't load your blocked list" onRetry={() => setTick((t) => t + 1)} headingLevel={4}>
          {error}
        </ErrorState>
      ) : !rows ? (
        <div className="set-blocked__list" aria-busy="true" aria-label="Loading blocked people">
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      ) : rows.length === 0 ? (
        <p className="set-blocked__empty">You haven&apos;t blocked anyone.</p>
      ) : (
        <ul className="set-blocked__list">
          {rows.map(({ user }) => (
            <li key={user.id}>
              <Avatar user={user} size={40} />
              <span>
                <b>{user.name}</b>
                <small>@{user.username}</small>
              </span>
              <Button
                size="sm"
                loading={busy === user.id}
                onClick={async () => {
                  const ok = await ask({
                    title: `Unblock ${user.name}?`,
                    message: "They will be able to find you and message you again. This also unblocks them in Dating.",
                    confirmLabel: "Unblock",
                  });
                  if (!ok) return;
                  setBusy(user.id);
                  try {
                    await api("blocks", { username: user.username, action: "unblock" });
                    setRows((r) => r?.filter((x) => x.user.id !== user.id) ?? null);
                    toast(`${user.name} is unblocked`, "success");
                  } catch (e) {
                    toast((e as Error).message || "Couldn't unblock. Try again.", "error");
                  } finally {
                    setBusy("");
                  }
                }}
              >
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SettingsPage({ me, act }: { me: Account; act: Act; setError: (m: string) => void }) {
  const [resent, setResent] = useState(false);
  return (
    <div className="settings-layout">
      <aside className="account-context"><section className="account-context-card account-context-card--blue"><span className="account-tile"><Settings size={20}/></span><h2>Your account</h2><p>Signed in as</p><strong className="settings-email">{me.email}</strong><Link href="#sign-in">Sign-in & email</Link></section><section className="account-context-card"><h2>Manage your space</h2><Link href="#appearance">Appearance</Link><Link href="#billing">Subscriptions</Link><Link href="#account">Account and data</Link></section></aside>
      <div className="settings-center"><PageHead icon={<Settings size={24} />} title="Settings" sub="Manage your profile, privacy, and account preferences." />
      <div className="set-main">
        <PreferencesForm key={JSON.stringify(prefsOf(me))} me={me} act={act} blocked={<BlockedPeople />} />
        <Section
          id="appearance"
          title="Appearance"
          hint="Light or Dark, or System to follow your device. Same as Display in the account menu; saved on this device."
        >
          <ThemeToggle />
        </Section>
        <Section id="sign-in" title="Sign-in & email">
          <div className="set-rows">
            <div className="set-row">
              <KeyRound size={20} aria-hidden="true" />
              <span>
                <b>No password needed</b>
                <small>
                  You sign in with a one-time code sent to your email, or with Google or Microsoft if you used them before. Signing in on a new device never
                  signs out your other sessions.
                </small>
              </span>
            </div>
            <div className="set-row" id="email">
              <Mail size={20} aria-hidden="true" />
              <span>
                <b>{me.email}</b>
                {me.emailVerified ? (
                  <small className="set-ok">
                    <BadgeCheck size={14} aria-hidden="true" /> Verified
                  </small>
                ) : (
                  <small className="set-warn">Not verified yet. Verify to publish, subscribe and send messages.</small>
                )}
              </span>
              {!me.emailVerified && (
                <Button
                  size="sm"
                  disabled={resent}
                  onClick={async () => {
                    if (await act("auth/resend", {})) setResent(true);
                  }}
                >
                  {resent ? "Link sent" : "Resend link"}
                </Button>
              )}
            </div>
          </div>
          {resent && (
            <p className="acc-hint" role="status">
              We sent a new verification link to {me.email}. It works once.
            </p>
          )}
        </Section>
        <Section id="billing" title="Subscriptions" hint="Payments are processed by Stripe. Manage each subscription on its page.">
          <ul className="set-links">
            <li>
              <Link href="/subscriptions">
                <CreditCard size={20} aria-hidden="true" />
                <span>
                  <b>Creator subscriptions</b>
                  <small>Creators you support, renewals and payment history</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link href="/dating/plans">
                <Heart size={20} aria-hidden="true" />
                <span>
                  <b>Dating membership</b>
                  <small>Your dating plan and what it includes</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link href="/creator/settings">
                <Sparkles size={20} aria-hidden="true" />
                <span>
                  <b>{me.role === "CREATOR" || me.role === "ADMIN" ? "Creator space" : "Become a creator"}</b>
                  <small>Your creator profile, price and payouts</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
          </ul>
        </Section>
        <Card as="section" className="acc-section" id="account" aria-labelledby="acc-account">
          <AccountSection />
        </Card>
      </div></div>
      <aside className="account-context"><section className="account-context-card account-context-card--purple"><span className="account-tile"><ShieldCheck size={20}/></span><h2>Privacy controls</h2><p>Review blocked people and choose how others can find you.</p><Link href="#privacy">Review privacy</Link></section><section className="account-context-card account-context-card--pink"><h2>Email status</h2><p>{me.emailVerified ? "Your email is verified." : "Verify your email to publish, subscribe and send messages."}</p></section></aside>
    </div>
  );
}
