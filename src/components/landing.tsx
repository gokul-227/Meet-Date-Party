"use client";
// Logged-out landing page: wordmark + tagline on the left, sign-in card on the right (classic social split layout).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Handshake, Heart, UsersRound } from "lucide-react";
import { api } from "@/lib/client";
import { LEGAL_LINKS } from "@/lib/legal";
import { oauthErrorMessage, oauthNext } from "@/lib/auth-messages";
import { Button } from "./ui/button";
import { ThemeToggle } from "./ui/theme";

function ProviderIcon({ id }: { id: string }) {
  if (id === "google")
    return (
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
    );
  if (id === "microsoft")
    return (
      <svg width="18" height="18" viewBox="0 0 23 23" aria-hidden="true">
        <path fill="#f35325" d="M1 1h10v10H1z" />
        <path fill="#81bc06" d="M12 1h10v10H12z" />
        <path fill="#05a6f0" d="M1 12h10v10H1z" />
        <path fill="#ffba08" d="M12 12h10v10H12z" />
      </svg>
    );
  return null;
}

export default function Landing({ oauthProviders = [] }: { oauthProviders?: { id: string; label: string }[] }) {
  const router = useRouter();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [next, setNext] = useState("/home");
  useEffect(() => {
    // Query-string state is client-only (the page is server-rendered without it).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(oauthErrorMessage());
    setNext(oauthNext());
  }, []);
  return (
    <div className="mdp-landing">
      <main className="mdp-landing__main" id="main-content">
        <section className="mdp-landing__intro">
          <p className="mdp-landing__word" aria-hidden="true">
            Meet-Date-Party
          </p>
          <h2 className="mdp-landing__tagline">
            Meet people, find events and go out together in your city.
          </h2>
          <ul className="mdp-landing__points">
            <li>
              <span className="mdp-ico mdp-ico--orange" aria-hidden="true">
                <CalendarDays size={18} />
              </span>
              Events, nightlife and places near you
            </li>
            <li>
              <span className="mdp-ico mdp-ico--amber" aria-hidden="true">
                <Handshake size={18} />
              </span>
              Find someone to go with
            </li>
            <li>
              <span className="mdp-ico mdp-ico--pink" aria-hidden="true">
                <Heart size={18} />
              </span>
              Dating that starts with shared plans
            </li>
            <li>
              <span className="mdp-ico mdp-ico--violet" aria-hidden="true">
                <UsersRound size={18} />
              </span>
              Communities for every interest
            </li>
          </ul>
        </section>
        <section className="mdp-landing__aside" aria-label="Log in">
          <div className="mdp-landing__card">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                const v = Object.fromEntries(new FormData(e.currentTarget));
                try {
                  await api("auth/login", v);
                  router.push(next);
                  router.refresh();
                } catch (err) {
                  setError((err as Error).message);
                  setBusy(false);
                }
              }}
            >
              <h2 className="sr-only">Log in to Meet-Date-Party</h2>
              {error && (
                <p role="alert" className="mdp-landing__error">
                  {error}
                </p>
              )}
              <input className="ui-input" name="email" type="email" required autoComplete="email" placeholder="Email address" aria-label="Email address" />
              <input
                className="ui-input"
                name="password"
                type="password"
                required
                minLength={12}
                autoComplete="current-password"
                placeholder="Password"
                aria-label="Password"
              />
              <Button type="submit" variant="primary" size="lg" block disabled={busy}>
                {busy ? "Logging in…" : "Log in"}
              </Button>
            </form>
            <Link className="mdp-landing__forgot" href="/forgot-password">
              Forgotten password?
            </Link>
            {oauthProviders.length > 0 && (
              <>
                <div className="mdp-landing__or" role="separator">
                  <span>or</span>
                </div>
                <div className="mdp-landing__oauth">
                  {oauthProviders.map((p) => (
                    <a
                      key={p.id}
                      className="ui-btn ui-btn--secondary ui-btn--lg ui-btn--block"
                      href={`/api/auth/oauth/${p.id}/start?next=${encodeURIComponent(next)}`}
                    >
                      <ProviderIcon id={p.id} />
                      Continue with {p.label}
                    </a>
                  ))}
                </div>
              </>
            )}
            <div className="mdp-landing__sep" />
            <Button href="/register" variant="success" size="lg" className="mdp-landing__create">
              Create new account
            </Button>
          </div>
          <p className="mdp-landing__browse">
            <Link href="/events">Browse events</Link> without an account.
          </p>
        </section>
      </main>
      <footer className="mdp-landing__footer">
        <nav aria-label="Legal">
          <Link href="/discover">Discover</Link>
          <Link href="/events">Events</Link>
          <Link href="/communities">Communities</Link>
          {LEGAL_LINKS.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="mdp-landing__footer-row">
          <span>Meet-Date-Party © {new Date().getFullYear()}</span>
          <ThemeToggle />
        </div>
      </footer>
    </div>
  );
}
