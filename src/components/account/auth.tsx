"use client";
// Auth pages: passwordless "Log in or sign up" (/login, /register), verify email, complete profile.
import Link from "next/link";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, CircleCheck, Compass, MailCheck, MailWarning, PartyPopper, Ticket, Users } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { BrandLogo } from "@/components/ui/brand-logo";
import { api as request } from "@/lib/client";
import { attributionHeaders, clearAttribution } from "@/lib/analytics/client";
import { profileDestination } from "@/lib/login-redirect";
import { oauthNext } from "@/lib/auth-messages";
import { LEGAL_NOTICE_TITLE } from "@/lib/legal";
import { forgetRef, splitRef } from "@/lib/invites";
import { CodeSignIn } from "./code-sign-in";
import type { Act } from "@/lib/types";
import "./account.css";
import "./auth-path.css";

export const AUTH_ROUTES = [
  "/login",
  "/register",
  "/verify-email",
  "/complete-profile",
];

const LABELS: Record<string, { label: string; auto?: string; hint?: string }> = {
  email: { label: "Email address", auto: "email" },
  name: { label: "Full name", auto: "name" },
  username: { label: "Username", auto: "username" },
};

/** Labelled required text fields with optional 18+/terms consent checkboxes. */
export function AccountForm({
  fields,
  submit,
  submitLabel,
  defaults = {},
  consent = false,
  onError,
}: {
  fields: string[];
  submit: (v: Record<string, FormDataEntryValue | boolean>) => Promise<unknown>;
  submitLabel: string;
  defaults?: Record<string, string>;
  consent?: boolean;
  onError: (message: string) => void;
}) {
  return (
    <form
      className="acc-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.currentTarget));
        try {
          const accepted = consent ? v.consent === "on" : false;
          const payload: Record<string, FormDataEntryValue | boolean> = { ...v };
          delete payload.consent;
          if (consent) {
            payload.ageConfirmed = accepted;
            payload.termsAccepted = accepted;
          }
          await submit(payload);
        } catch (err) {
          onError((err as Error).message);
        }
      }}
    >
      {fields.map((f) => {
        const meta = LABELS[f] ?? { label: f.replaceAll("_", " ") };
        return (
          <label className="acc-field" key={f}>
            <span>
              {meta.label}
              {meta.hint && <small>{meta.hint}</small>}
            </span>
            <input
              required
              name={f}
              defaultValue={defaults[f] ?? ""}
              type={f === "email" ? "email" : "text"}
              autoComplete={meta.auto}
            />
          </label>
        );
      })}
      {consent && (
        <label className="acc-check">
          <input type="checkbox" name="consent" required />
          <span>
            I am 18 or older and accept the <Link href="/terms">Terms</Link> and{" "}
            <Link href="/privacy">Privacy Policy</Link>
          </span>
        </label>
      )}
      <Button type="submit" variant="primary" size="lg" block>
        {submitLabel}
      </Button>
    </form>
  );
}

const COPY: Record<string, { title: string; lede: string }> = {
  "/login": {
    title: "Log in or join free",
    lede: "Enter your email and we send you a code. New here? The same code creates your account.",
  },
  "/register": {
    title: "Join Meet-Date-Party free",
    lede: "Create your account with an email code. No password needed.",
  },
  "/verify-email": { title: "Confirm your email", lede: "One tap and your account is fully active." },
  "/complete-profile": {
    title: "Almost done",
    lede: "Add your name and confirm you're 18+ to finish.",
  },
};

function CompleteProfileForm({
  pendingUsername,
  pendingName,
  next: nextWithRef,
  inviter,
  onError,
  onDone,
}: {
  pendingUsername?: string;
  pendingName?: string;
  next: string;
  /** First name of the member whose invite link was used, when the link is active. */
  inviter?: string;
  onError: (m: string) => void;
  onDone: (to: string) => void;
}) {
  const { path: next, ref } = splitRef(nextWithRef);
  const [useInvite, setUseInvite] = useState(true);
  const [name, setName] = useState(pendingName ?? "");
  const [username, setUsername] = useState(pendingUsername ?? "");
  const [editUsername, setEditUsername] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="acc-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const accepted = form.get("consent") === "on";
        const trimmedName = name.trim();
        if (trimmedName.length < 2) {
          onError("Please enter your name (at least 2 characters).");
          return;
        }
        if (!accepted) {
          onError("Please confirm you are 18 or older and accept the Terms and Privacy Policy.");
          return;
        }
        setBusy(true);
        onError("");
        try {
          const payload: Record<string, string | boolean> = {
            name: trimmedName,
            ageConfirmed: accepted,
            termsAccepted: accepted,
          };
          if (editUsername && username.trim()) payload.username = username.trim().toLowerCase();
          if (ref && inviter && useInvite) payload.ref = ref;
          // First-touch campaign labels go with the request that completes sign-up, then are forgotten.
          await request("auth/oauth/complete", payload, attributionHeaders());
          clearAttribution();
          forgetRef();
          onDone(profileDestination(next));
        } catch (err) {
          onError((err as Error).message || "Could not finish sign-up. Please try again.");
          setBusy(false);
        }
      }}
    >
      {inviter && ref && (
        <label className="acc-check acc-invited">
          <input type="checkbox" checked={useInvite} onChange={(e) => setUseInvite(e.target.checked)} />
          <span>
            Tell {inviter} that I joined. {inviter} invited you and will see your name, username and photo.
          </span>
        </label>
      )}
      <label className="acc-field">
        <span>Your name</span>
        <input
          required
          minLength={2}
          maxLength={70}
          name="name"
          type="text"
          autoComplete="name"
          placeholder="What should we call you?"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {editUsername ? (
        <label className="acc-field">
          <span>
            Username <small>Optional — lowercase letters, digits and underscores</small>
          </span>
          <input
            name="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
      ) : (
        pendingUsername && (
          <p className="acc-optional-row">
            Handle: <strong>@{pendingUsername}</strong>{" "}
            <button type="button" className="acc-link" onClick={() => setEditUsername(true)}>
              Change
            </button>
          </p>
        )
      )}
      <label className="acc-check">
        <input type="checkbox" name="consent" required />
        <span>
          I am 18 or older and accept the <Link href="/terms">Terms</Link> and{" "}
          <Link href="/privacy">Privacy Policy</Link>
        </span>
      </label>
      <Button type="submit" variant="primary" size="lg" block loading={busy}>
        {busy ? "Finishing…" : next && next !== "/home" ? "Continue" : "Finish sign-up"}
      </Button>
    </form>
  );
}

/**
 * /verify-email: confirms the email from the ?token link with one tap (an explicit tap, so link scanners in mail
 * clients cannot use the token up). A missing or malformed token never reaches the API (CODE-011).
 */
function VerifyEmail() {
  const token = useSearchParams().get("token") ?? "";
  const valid = /^[A-Za-z0-9_-]{64}$/.test(token);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  if (!valid)
    return (
      <div className="acc-form">
        <div className="acc-verify acc-verify--warn" role="alert">
          <MailWarning size={22} aria-hidden="true" />
          <p>
            <b>This link is incomplete.</b> Open the newest verification email and tap the button in it, or request a
            new link from your email settings.
          </p>
        </div>
        <Button variant="primary" size="lg" block href="/settings#email">
          Request a new link
        </Button>
      </div>
    );
  if (state === "done")
    return (
      <div className="acc-form">
        <div className="acc-verify acc-verify--ok" role="status">
          <CircleCheck size={22} aria-hidden="true" />
          <p>
            <b>Your email is confirmed.</b> You can now publish, subscribe and send messages.
          </p>
        </div>
        <Button variant="primary" size="lg" block href="/home">
          Continue
        </Button>
      </div>
    );
  return (
    <div className="acc-form">
      {state === "error" && (
        <div className="acc-verify acc-verify--warn" role="alert">
          <MailWarning size={22} aria-hidden="true" />
          <p>
            <b>{message || "This link is invalid or expired."}</b> Links work once and expire. Request a new one from
            your <Link href="/settings#email">email settings</Link>.
          </p>
        </div>
      )}
      <Button
        variant="primary"
        size="lg"
        block
        loading={state === "busy"}
        icon={<MailCheck size={20} />}
        onClick={async () => {
          setState("busy");
          try {
            await request("auth/verify", { token });
            setState("done");
          } catch (e) {
            setMessage((e as Error).message);
            setState("error");
          }
        }}
      >
        Verify email
      </Button>
    </div>
  );
}

export function AuthPanel({
  route,
  setError,
  oauthError,
  oauthProviders,
  pendingUsername,
  pendingName,
  initialNext,
  inviter,
}: {
  route: string;
  act?: Act;
  setError: (m: string) => void;
  oauthError: string;
  oauthProviders: { id: string; label: string }[];
  pendingUsername?: string;
  pendingName?: string;
  initialNext?: string;
  inviter?: string;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<"email" | "code">("email");
  const next = initialNext ?? oauthNext();
  const baseCopy = COPY[route] ?? COPY["/login"];
  const copy =
    (route === "/login" || route === "/register") && oauthProviders.length > 0
      ? {
          ...baseCopy,
          lede:
            route === "/register"
              ? "Join free with an account below, or with an email code. No password needed."
              : "Continue with an account below, or with an email code. New here? This creates your account.",
        }
      : baseCopy;
  const done = (to: string) => {
    router.push(to);
    router.refresh();
  };
  const body =
    route === "/login" || route === "/register" ? (
      <CodeSignIn next={next} oauthProviders={oauthProviders} initialError={oauthError} onStep={setStage} />
    ) : route === "/complete-profile" ? (
      <CompleteProfileForm
        pendingUsername={pendingUsername}
        pendingName={pendingName}
        next={next}
        inviter={inviter}
        onError={setError}
        onDone={done}
      />
    ) : (
      <VerifyEmail />
    );
  const isSignIn = route === "/login" || route === "/register";
  const compact = isSignIn || route === "/complete-profile";
  const nextQ = next && next !== "/home" ? "?next=" + encodeURIComponent(next) : "";
  return (
    <div className={compact ? "acc-auth acc-entry" : "acc-auth"}>
      <div className="acc-auth__intro">
        <Link href="/" className="acc-auth__brand" aria-label="Meet-Date-Party home">
          <BrandLogo size={compact ? 48 : 40} className="acc-auth__logo" />
          <span>
            <b className="acc-auth__name">Meet-Date-Party</b>
            {!compact && <small>Go out. Meet people. Fall for someone.</small>}
          </span>
        </Link>
        {compact ? (
          <p className="acc-entry__value">
            {isSignIn ? "Go out. Meet someone." : "Choose how people will see your name when you join an event or community."}
          </p>
        ) : (
          <>
            <p className="acc-auth__headline">
              Meet people near you.
            </p>
            <p className="acc-auth__para">
              Find local events, make plans with friends or meet someone for a date.
            </p>
          </>
        )}
        <ul className="acc-auth__perks">
          <li>
            <span className="acc-auth__perk-icon" aria-hidden="true">
              <CalendarDays size={22} />
            </span>
            <span>
              <b>Discover events and nightlife</b>
              <small>Concerts, parties, workshops and venues in your city.</small>
            </span>
          </li>
          <li>
            <span className="acc-auth__perk-icon" aria-hidden="true">
              <Users size={22} />
            </span>
            <span>
              <b>Go out together</b>
              <small>Join communities and find people who want to go to the same event.</small>
            </span>
          </li>
          <li>
            <span className="acc-auth__perk-icon" aria-hidden="true">
              <PartyPopper size={22} />
            </span>
            <span>
              <b>Date on your own terms</b>
              <small>Meet people who share your plans, with safety tools built in.</small>
            </span>
          </li>
        </ul>
      </div>
      <div className="acc-auth__side">
        <Card className="acc-auth__card" aria-labelledby="acc-auth-title">
          {compact && (
            <ol className="acc-path" aria-label="Sign-in steps">
              {(["Email", "Code", "Your name"] as const).map((label, i) => {
                const at = route === "/complete-profile" ? 2 : stage === "code" ? 1 : 0;
                return (
                  <li key={label} aria-current={i === at ? "step" : undefined} data-done={i < at || undefined}>
                    {i + 1}. {label}
                    {i === 2 && at < 2 && <span className="sr-only"> (new accounts only)</span>}
                  </li>
                );
              })}
            </ol>
          )}
          <h1 id="acc-auth-title">{copy.title}</h1>
          <p className="acc-auth__lede">{copy.lede}</p>
          {oauthError && !isSignIn && (
            <p role="alert" className="acc-error">
              {oauthError}
            </p>
          )}
          {body}
          <div className="acc-auth__links">
            {isSignIn && (
              <Link className="acc-auth__help" href="/contact">
                Having trouble signing in?
              </Link>
            )}
            {route === "/login" ? (
              stage === "email" && (
                <>
                  <hr className="acc-auth__or" />
                  <Link className="acc-auth__create" rel="nofollow" href={"/register" + nextQ}>
                    Create new account
                  </Link>
                </>
              )
            ) : route === "/register" ? (
              <Link className="acc-link" href={"/login" + nextQ}>
                Already have an account? Sign in
              </Link>
            ) : route === "/complete-profile" ? (
              <button
                type="button"
                className="acc-link"
                onClick={async () => {
                  await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
                  router.push("/login");
                  router.refresh();
                }}
              >
                Not you? Use a different email
              </button>
            ) : null}
          </div>
        </Card>
        {isSignIn && stage === "email" && (
          <nav className="acc-auth__browse" aria-labelledby="acc-browse-title">
            <h2 id="acc-browse-title">Just looking around?</h2>
            <p>You can browse all of this without an account.</p>
            <div>
              <Link href="/events">
                <Ticket size={22} aria-hidden="true" /> Events
              </Link>
              <Link href="/things-to-do">
                <Compass size={22} aria-hidden="true" /> Things to do
              </Link>
              <Link href="/communities">
                <Users size={22} aria-hidden="true" /> Communities
              </Link>
            </div>
          </nav>
        )}
        <footer className="acc-auth__foot">
          <nav aria-label="Legal">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/safety">Safety</Link>
            <Link href="/help">Help</Link>
            <Link href="/impressum">{LEGAL_NOTICE_TITLE}</Link>
          </nav>
          <p>Meet-Date-Party · {new Date().getFullYear()}</p>
        </footer>
      </div>
    </div>
  );
}
