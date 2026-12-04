"use client";
// Auth pages (login, register, forgot/reset password, verify email, complete profile). Logic unchanged from the
// original experience.tsx panel: same field names, validation, endpoints and redirects.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Heart, MailCheck, Users } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { api as request } from "@/lib/client";
import { oauthNext } from "@/lib/auth-messages";
import type { Act } from "@/lib/types";
import "./account.css";

export const AUTH_ROUTES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/complete-profile",
];

const LABELS: Record<string, { label: string; auto?: string; hint?: string }> = {
  email: { label: "Email address", auto: "email" },
  password: { label: "Password", hint: "At least 12 characters." },
  name: { label: "Full name", auto: "name" },
  username: { label: "Username", auto: "username" },
  currentPassword: { label: "Current password", auto: "current-password" },
  newPassword: { label: "New password", auto: "new-password", hint: "At least 12 characters." },
};

/** Labelled fields with the original validation rules (required, 12+ char passwords). */
export function AccountForm({
  fields,
  submit,
  submitLabel,
  defaults = {},
  consent = false,
  newPassword = false,
  onError,
}: {
  fields: string[];
  submit: (v: Record<string, FormDataEntryValue | boolean>) => Promise<unknown>;
  submitLabel: string;
  defaults?: Record<string, string>;
  consent?: boolean;
  newPassword?: boolean;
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
        const isPassword = f.toLowerCase().includes("password");
        return (
          <label className="acc-field" key={f}>
            <span>
              {meta.label}
              {meta.hint && newPassword && <small>{meta.hint}</small>}
            </span>
            <input
              required
              name={f}
              defaultValue={defaults[f] ?? ""}
              type={isPassword ? "password" : f === "email" ? "email" : "text"}
              minLength={isPassword ? 12 : undefined}
              autoComplete={
                meta.auto ?? (isPassword ? (newPassword ? "new-password" : "current-password") : undefined)
              }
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
  "/login": { title: "Log in to Meet-Date-Party", lede: "Welcome back. Your plans are waiting." },
  "/register": { title: "Create a new account", lede: "It's quick and easy." },
  "/forgot-password": { title: "Find your account", lede: "Enter your email and we'll send you a reset link." },
  "/reset-password": { title: "Choose a new password", lede: "Use at least 12 characters." },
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
    route === "/login" ? (
      <AccountForm
        fields={["email", "password"]}
        submitLabel="Log in"
        onError={setError}
        submit={async (v) => {
          await request("auth/login", v);
          done("/home");
        }}
      />
    ) : route === "/register" ? (
      <AccountForm
        fields={["name", "username", "email", "password"]}
        submitLabel="Create account"
        consent
        newPassword
        onError={setError}
        submit={async (v) => {
          await request("auth/register", v);
          done("/home");
        }}
      />
    ) : route === "/complete-profile" ? (
      <AccountForm
        fields={["username"]}
        submitLabel="Finish sign-up"
        consent
        defaults={{ username: pendingUsername ?? "" }}
        onError={setError}
        submit={async (v) => {
          await request("auth/oauth/complete", v);
          done(oauthNext());
        }}
      />
    ) : route === "/forgot-password" ? (
      <AccountForm
        fields={["email"]}
        submitLabel="Send reset link"
        onError={setError}
        submit={(v) => act("auth/forgot", v)}
      />
    ) : route === "/reset-password" ? (
      <AccountForm
        fields={["password"]}
        submitLabel="Save new password"
        newPassword
        onError={setError}
        submit={(v) => act("auth/reset", { ...v, token: token() })}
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
        {oauthError && (
          <p role="alert" className="acc-error">
            {oauthError}
          </p>
        )}
        {body}
        {(route === "/login" || route === "/register") && oauthProviders.length > 0 && (
          <>
            <p className="acc-divider">or</p>
            <div className="acc-oauth">
              {oauthProviders.map((p) => (
                <a
                  key={p.id}
                  className="ui-btn ui-btn--secondary ui-btn--lg ui-btn--block"
                  href={`/api/auth/oauth/${p.id}/start?next=${encodeURIComponent(oauthNext())}`}
                >
                  Continue with {p.label}
                </a>
              ))}
            </div>
          </>
        )}
        <div className="acc-auth__links">
          {route === "/login" ? (
            <>
              <Link className="acc-link" href="/forgot-password">
                Forgot password?
              </Link>
              <Button variant="success" size="lg" href="/register">
                Create new account
              </Button>
            </>
          ) : route === "/register" ? (
            <Link className="acc-link" href="/login">
              Already have an account? Log in
            </Link>
          ) : (
            <>
              <Link className="acc-link" href="/login">
                Log in
              </Link>
              <Link className="acc-link" href="/register">
                Create account
              </Link>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
