"use client";
// Auth pages: passwordless "Log in or sign up" (/login, /register), verify email, complete profile.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Heart, MailCheck, Users } from "lucide-react";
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
          await submit({ ...v, ageConfirmed: v.ageConfirmed === "on", termsAccepted: v.termsAccepted === "on" });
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
        <>
          <label className="acc-check">
            <input type="checkbox" name="ageConfirmed" required /> <span>I am 18 or older</span>
          </label>
          <label className="acc-check">
            <input type="checkbox" name="termsAccepted" required />
            <span>
              I accept the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>
            </span>
          </label>
        </>
      )}
      <Button type="submit" variant="primary" size="lg" block>
        {submitLabel}
      </Button>
    </form>
  );
}

const COPY: Record<string, { title: string; lede: string }> = {
  "/login": { title: "Log in or sign up", lede: "No password needed. Use Google, Microsoft or a code we email you." },
  "/register": { title: "Log in or sign up", lede: "No password needed. Use Google, Microsoft or a code we email you." },
  "/verify-email": { title: "Confirm your email", lede: "One tap and your account is fully active." },
  "/complete-profile": {
    title: "Finish signing up",
    lede: "Confirm you are 18 or older, accept the terms and pick your username.",
  },
};

export function AuthPanel({
  route,
  act,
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
  const token = () => new URLSearchParams(location.search).get("token");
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
      <div className="acc-form">
        <Button variant="primary" size="lg" block icon={<MailCheck size={20} />} onClick={() => act("auth/verify", { token: token() })}>
          Verify email
        </Button>
      </div>
    );
  return (
    <div className="acc-auth">
      <div className="acc-auth__intro">
        <h1>Meet-Date-Party</h1>
        <p>Find events, meet new people and make plans with friends, all in one place.</p>
        <ul className="acc-auth__perks">
          <li>
            <CalendarDays aria-hidden="true" /> Discover events and nightlife near you
          </li>
          <li>
            <Users aria-hidden="true" /> Join communities and go together
          </li>
          <li>
            <Heart aria-hidden="true" /> Date on your own terms
          </li>
        </ul>
      </div>
      <Card className="acc-auth__card" aria-labelledby="acc-auth-title">
        <h2 id="acc-auth-title">{copy.title}</h2>
        <p className="acc-auth__lede">{copy.lede}</p>
        {oauthError && route !== "/login" && route !== "/register" && (
          <p role="alert" className="acc-error">
            {oauthError}
          </p>
        )}
        {body}
        {route !== "/login" && route !== "/register" && (
          <div className="acc-auth__links">
            <Link className="acc-link" href="/login">
              Log in or sign up
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}
