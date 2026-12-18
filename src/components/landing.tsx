"use client";
// Logged-out landing page: wordmark + tagline on the left, sign-in card on the right (classic social split layout).
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, Handshake, Heart, UsersRound } from "lucide-react";
import { LEGAL_LINKS } from "@/lib/legal";
import { oauthErrorMessage, oauthNext } from "@/lib/auth-messages";
import { CodeSignIn } from "./account/code-sign-in";
import { ThemeToggle } from "./ui/theme";

export default function Landing({ oauthProviders = [], children }: { oauthProviders?: { id: string; label: string }[]; children?: React.ReactNode }) {
  const [error, setError] = useState(""),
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
          <p className="mdp-landing__word">
            <span className="mdp-brand__mark" aria-hidden="true"><Heart size={24} fill="currentColor" /></span>
            Meet-Date-Party
          </p>
          <h2 className="mdp-landing__tagline">
            Meet people, find events and go out together in your city.
          </h2>
          <ul className="mdp-landing__points">
            <li>
              <span className="mdp-ico" aria-hidden="true">
                <CalendarDays size={18} />
              </span>
              Events, nightlife and places near you
            </li>
            <li>
              <span className="mdp-ico" aria-hidden="true">
                <Handshake size={18} />
              </span>
              Find someone to go with
            </li>
            <li>
              <span className="mdp-ico" aria-hidden="true">
                <Heart size={18} />
              </span>
              Dating that starts with shared plans
            </li>
            <li>
              <span className="mdp-ico" aria-hidden="true">
                <UsersRound size={18} />
              </span>
              Communities for every interest
            </li>
          </ul>
        </section>
        <section className="mdp-landing__aside" aria-label="Log in">
          <div className="mdp-landing__card">
            <h2 className="mdp-landing__card-title">Log in or sign up</h2>
            <CodeSignIn next={next} oauthProviders={oauthProviders} initialError={error} />
          </div>
          <p className="mdp-landing__browse">
            <Link href="/events">Browse events</Link> without an account.
          </p>
        </section>
      </main>
      {children}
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
        <nav aria-label="Popular cities">
          <Link href="/things-to-do">Things to do</Link>
          {POPULAR_CITIES.map(([slug, name]) => (
            <Link key={slug} href={thingsToDoHref(slug)}>
              {name}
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
