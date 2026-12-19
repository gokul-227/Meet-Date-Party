"use client";
// Auth pages: passwordless "Log in or sign up" (/login, /register), verify email, complete profile.
import Link from "next/link";
import { HeroCityPartyArt } from "@/components/artwork/illustrations";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, CircleCheck, Heart, MailCheck, MailWarning, PartyPopper, Users } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { api as request } from "@/lib/client";
import { oauthNext } from "@/lib/auth-messages";
import { CodeSignIn } from "./code-sign-in";
import type { Act } from "@/lib/types";
import "./account.css";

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
    title: "Welcome back",
    lede: "Continue with one of the accounts below, or sign in with an email code. No password needed.",
  },
  "/register": {
    title: "Join Meet-Date-Party",
    lede: "Create your free account with one of the accounts below, or with an email code. No password needed.",
  },
  "/verify-email": { title: "Confirm your email", lede: "One tap and your account is fully active." },
  "/complete-profile": {
    title: "Finish signing up",
    lede: "Confirm you are 18 or older, accept the terms and pick your username.",
  },
};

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
}: {
  route: string;
  act: Act;
  setError: (m: string) => void;
  oauthError: string;
  oauthProviders: { id: string; label: string }[];
  pendingUsername?: string;
}) {
  const router = useRouter();
  const copy = COPY[route] ?? COPY["/login"];
  const done = (to: string) => {
    router.push(to);
    router.refresh();
  };
  const body =
    route === "/login" || route === "/register" ? (
      <CodeSignIn next={oauthNext()} oauthProviders={oauthProviders} initialError={oauthError} />
    ) : route === "/complete-profile" ? (
      <AccountForm
        fields={["username"]}
        submitLabel="Finish sign-up"
        consent
        defaults={{ username: pendingUsername ?? "" }}
        onError={setError}
        submit={async (v) => {
          await request("auth/oauth/complete", v);
          // New accounts get the short onboarding (city, interests, opt-ins) before their first Home.
          done(`/welcome?next=${encodeURIComponent(oauthNext())}`);
        }}
      />
    ) : (
      <VerifyEmail />
    );
  const isSignIn = route === "/login" || route === "/register";
  const nextQ = (() => {
    const n = oauthNext();
    return n && n !== "/home" ? "?next=" + encodeURIComponent(n) : "";
  })();
  return (
    <div className="acc-auth">
      <div className="acc-auth__intro">
        <Link href="/" className="acc-auth__brand" aria-label="Meet-Date-Party home">
          <span className="acc-auth__logo" aria-hidden="true">
            <Heart size={26} fill="currentColor" />
          </span>
          <span>
            <b>Meet-Date-Party</b>
            <small>Go out. Meet people. Fall for someone.</small>
          </span>
        </Link>
        <div className="acc-auth__art"><HeroCityPartyArt /></div>
        <p className="acc-auth__headline">
          Meet people near you.
        </p>
        <p className="acc-auth__para">
          Find local events, make plans with friends or meet someone for a date.
        </p>
        <ul className="acc-auth__perks">
          <li>
            <span className="acc-auth__perk-icon" aria-hidden="true">
              <CalendarDays size={22} />
            </span>
            <span>
              <b>Discover events and nightlife</b>
              <small>Concerts, parties, workshops and venues in your city, updated every day.</small>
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
          <h1 id="acc-auth-title">{copy.title}</h1>
          <p className="acc-auth__lede">{copy.lede}</p>
          {oauthError && !isSignIn && (
            <p role="alert" className="acc-error">
              {oauthError}
            </p>
          )}
          {body}
          <div className="acc-auth__links">
            {route === "/login" ? (
              <Link className="acc-link" href={"/register" + nextQ}>
                New here? Create an account
              </Link>
            ) : route === "/register" ? (
              <Link className="acc-link" href={"/login" + nextQ}>
                Already have an account? Sign in
              </Link>
            ) : (
              <Link className="acc-link" href="/login">
                Sign in or create an account
              </Link>
            )}
            {isSignIn && (
              <Link className="acc-auth__help" href="/contact">
                Having trouble signing in?
              </Link>
            )}
          </div>
        </Card>
        <footer className="acc-auth__foot">
          <nav aria-label="Legal">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/safety">Safety</Link>
            <Link href="/impressum">Impressum</Link>
          </nav>
          <p>Meet-Date-Party · 2026</p>
        </footer>
      </div>
    </div>
  );
}
