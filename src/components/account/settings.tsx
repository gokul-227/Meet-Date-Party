"use client";
// /settings: profile, notifications, privacy, blocked people, appearance, sign-in & email, billing, data & account.
// Same API calls as before: POST settings (one payload for profile + toggles), GET/POST blocks, auth/resend,
// account export/delete (AccountSection). Nothing here changes what the server does.
/* Avatar preview is authenticated media; skip next/image. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { BadgeCheck, Bell, Camera, ChevronRight, CreditCard, Database, Flag, Heart, KeyRound, Mail, ShieldCheck, Sparkles, SunMoon, UserRound, UserX, type LucideIcon } from "lucide-react";
import { Avatar, Button, Card, ErrorState, Input, Skeleton, Switch, useConfirm, useToast } from "@/components/ui";
import { ThemeToggle } from "@/components/ui/theme";
import { api } from "@/lib/client";
import type { Account, Act, Identity } from "@/lib/types";
import { upload } from "@/components/workspace-forms";
import { AccountSection } from "./account-deletion";
import { YourReports } from "./your-reports";
import { TitleBand } from "@/components/title-band/title-band";
import "./account.css";
import "./settings.css";
import "./settings-look.css";

type Tone = "pink" | "orange" | "violet" | "blue" | "green" | "amber";
/** The settings sections, in page order: the tiles at the top and each card's icon come from here (colours as in the shell's section menu). */
const SECTIONS: { id: string; title: string; icon: LucideIcon; tone: Tone }[] = [
  { id: "profile", title: "Profile", icon: UserRound, tone: "pink" },
  { id: "notifications", title: "Notifications", icon: Bell, tone: "violet" },
  { id: "privacy", title: "Privacy & safety", icon: ShieldCheck, tone: "orange" },
  { id: "appearance", title: "Appearance", icon: SunMoon, tone: "blue" },
  { id: "sign-in", title: "Sign-in & email", icon: KeyRound, tone: "green" },
  { id: "appeals", title: "Your reports", icon: Flag, tone: "pink" },
  { id: "billing", title: "Subscriptions", icon: CreditCard, tone: "amber" },
  { id: "account", title: "Your data and account", icon: Database, tone: "pink" },
];
const sectionOf = (id: string) => SECTIONS.find((x) => x.id === id)!;

function Tile({ id }: { id: string }) {
  const { icon: Icon, tone } = sectionOf(id);
  return (
    <span className={"set-tile set-tile--" + tone} aria-hidden="true">
      <Icon size={22} />
    </span>
  );
}

function SectionTiles() {
  return (
    <nav className="set-tiles" aria-label="Settings sections">
      {SECTIONS.map((x) => (
        <a key={x.id} href={"#" + x.id}>
          <Tile id={x.id} />
          <span>{x.title}</span>
        </a>
      ))}
    </nav>
  );
}

function Section({ id, hint, children }: { id: string; hint?: ReactNode; children: ReactNode }) {
  const { title } = sectionOf(id);
  return (
    <Card as="section" className="acc-section" id={id} aria-labelledby={"set-" + id}>
      <h2 id={"set-" + id} className="set-title">
        <Tile id={id} />
        {title}
      </h2>
      {hint && <p className="acc-hint">{hint}</p>}
      {children}
    </Card>
  );
}

type Prefs = { name: string; username: string; avatarId: string | null; emailNotifications: boolean; allowMessages: boolean; measureReturns: boolean; privateProfile: boolean };
const prefsOf = (me: Account): Prefs => ({
  name: me.name,
  username: me.username,
  avatarId: me.avatarId,
  emailNotifications: me.settings?.emailNotifications ?? true,
  allowMessages: me.settings?.allowMessages ?? true,
  measureReturns: me.settings?.measureReturns ?? false,
  privateProfile: me.settings?.privateProfile ?? false,
});

/** Profile, notification and privacy fields. One `settings` payload as before; a save bar appears when something changed. */
function PreferencesForm({ me, act, blocked }: { me: Account; act: Act; blocked: ReactNode }) {
  // What the server has: starts from the account and moves on after each save, so typed text survives a photo save.
  const [saved, setSaved] = useState<Prefs>(() => prefsOf(me));
  const [v, setV] = useState<Prefs>(saved);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  const dirty = (Object.keys(saved) as (keyof Prefs)[]).some((k) => saved[k] !== v[k]);
  const set = <K extends keyof Prefs>(k: K, x: Prefs[K]) => setV((p) => ({ ...p, [k]: x }));
  /** The photo is saved the moment it is picked or removed; other unsaved fields stay as typed. */
  const savePhoto = async (avatarId: string | null) => {
    setPhotoBusy(true);
    const r = await act("settings", { ...saved, avatarId });
    setPhotoBusy(false);
    if (!r) return setError("Your photo wasn't saved. Try again.");
    setSaved((p) => ({ ...p, avatarId }));
    set("avatarId", avatarId);
    toast(avatarId ? "Photo saved. People see it next to your name." : "Photo removed", "success");
  };
  return (
    <form
      className="set-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const next = { ...v, name: v.name.trim(), username: v.username.trim() };
        const r = await act("settings", next);
        setBusy(false);
        if (r) {
          setSaved(next);
          setV(next);
          toast("Settings saved", "success");
        }
        else setError("Your changes weren't saved. See the message at the top of the page, then try again.");
      }}
    >
      <Section id="profile" hint="How you appear to other people.">
        <div className="set-avatar">
          {v.avatarId ? (
            <img className="set-avatar__img" alt="Your profile picture" src={"/api/media/" + v.avatarId} />
          ) : (
            <Avatar user={{ ...me, avatarId: null }} size={72} />
          )}
          <div className="set-avatar__actions">
            <label className={"ui-btn ui-btn--secondary set-file" + (uploading ? " is-loading" : "")}>
              <Camera size={18} aria-hidden="true" />
              {uploading || photoBusy ? "Saving photo…" : v.avatarId ? "Change photo" : "Add photo"}
              <input
                type="file"
                name="avatar"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading || photoBusy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setUploading(true);
                  setError("");
                  try {
                    await savePhoto(await upload(file, "avatar"));
                  } catch (err) {
                    setError((err as Error).message || "Upload failed. Try a JPEG, PNG or WebP image.");
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            {v.avatarId && (
              <Button variant="ghost" size="sm" loading={photoBusy} onClick={() => savePhoto(null)}>
                Remove photo
              </Button>
            )}
            <small className="acc-hint">JPEG, PNG or WebP. Saved as soon as you pick it.</small>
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
            hint={me.role === "CREATOR" || me.role === "ADMIN" ? "Your profile link: /" + (v.username.trim() || "username") : "People use it to find, invite or block you."}
            value={v.username}
            onChange={(e) => set("username", e.target.value)}
          />
        </div>
      </Section>
      <Section id="notifications" hint="In-app notifications always appear under the bell. Choose what also reaches your inbox.">
        <div className="set-switches">
          <Switch
            label="Email notifications"
            hint="Emails about new messages and activity on your posts."
            name="emailNotifications"
            checked={v.emailNotifications}
            onChange={(e) => set("emailNotifications", e.target.checked)}
          />
        </div>
        <p className="set-safety-link">
          <Heart size={18} aria-hidden="true" /> Dating likes, matches, messages and account updates can be turned off one by one.{" "}
          <Link href="/dating/settings">Choose in dating settings</Link>
        </p>
      </Section>
      <Section id="privacy" hint="Control who can reach you and who sees your profile.">
        <div className="set-switches">
          <Switch
            label="Allow direct messages"
            hint="Let people start a conversation with you. Existing chats stay."
            name="allowMessages"
            checked={v.allowMessages}
            onChange={(e) => set("allowMessages", e.target.checked)}
          />
          <Switch
            label="Count my return visits"
            hint="Save the week you first open Home after opting in and whether you return the next week. Staff see totals only. Turning this off clears your counts."
            name="measureReturns"
            checked={v.measureReturns}
            onChange={(e) => set("measureReturns", e.target.checked)}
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
        <Button type="submit" variant="primary" loading={busy} disabled={!dirty || uploading || photoBusy}>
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
        <div role="status" className="set-blocked__list" aria-busy="true" aria-label="Loading blocked people">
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
  // Links such as /settings#appeals (from a notification) arrive before the page has drawn; go to the section now.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <>
      <TitleBand title="Settings" sub={"Signed in as " + me.email} tone="dusk" art="people" />
      <SectionTiles />
      <div className="set-main">
        <PreferencesForm key={me.id} me={me} act={act} blocked={<BlockedPeople />} />
        <div className="set-side">
        <Section
          id="appearance"
          hint="Light or Dark, or System to follow your device. Same as Display in the account menu; saved on this device."
        >
          <ThemeToggle />
        </Section>
        <Section id="sign-in">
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
        <Section id="appeals" hint="What you reported and what was decided (the 50 most recent). A person looks at every appeal, and a second moderator where there is one.">
          <YourReports key={me.id} />
        </Section>
        <Section id="billing" hint="Manage each subscription on its page.">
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
          <AccountSection email={me.email} icon={<Tile id="account" />} />
        </Card>
        </div>
      </div>
    </>
  );
}
