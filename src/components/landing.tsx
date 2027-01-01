"use client";
import { PublicBar } from "./public-bar";
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronRight,
  MapPin,
  Handshake,
  Heart,
  UsersRound,
  Lightbulb,
} from "lucide-react";
import { oauthErrorMessage, oauthNext } from "@/lib/auth-messages";
import { PublicFooter } from "./public/kit";
import "@/app/landing.css";
import { CodeSignIn } from "./account/code-sign-in";
import { LANDING_FAQ } from "@/lib/landing-faq";

export default function Landing({
  oauthProviders = [],
  children,
}: {
  oauthProviders?: { id: string; label: string }[];
  children?: React.ReactNode;
}) {
  const [error, setError] = useState(""),
    [next, setNext] = useState("/home");
  useEffect(() => {
    // Query-string state is client-only (the page is server-rendered without it).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(oauthErrorMessage());
    setNext(oauthNext());
  }, []);
  const plans = [
    [
      CalendarDays,
      "/events",
      "Events",
      "Find a concert, workshop or night out.",
    ],
    [
      UsersRound,
      "/communities",
      "Communities",
      "Join a group that shares your interests.",
    ],
    [
      Handshake,
      "/go-together",
      "Outings",
      "Find someone to go with or make a plan.",
    ],
    [
      Heart,
      "/dating/discover",
      "Dating",
      "Meet someone who likes the same things.",
    ],
  ] as const;
  return (
    <div className="pub-home">
      <PublicBar active="home" />
      <main id="main-content">
        <div className="pub-top">
          <section className="pub-hero" aria-label="Welcome to Meet-Date-Party">
            <div className="pub-hero__banner">
              <div className="pub-hero__copy">
                <span className="pub-hero__kicker">Meet-Date-Party · 18+</span>
                <h1>Make plans in your city</h1>
                <p>Find an event, join a group or meet someone to go with. Dating is optional.</p>
                <a className="pub-hero__cta" href="#join">Join free</a>
                <ul className="pub-hero__facts" aria-label="Good to know">
                  <li><Check size={14} aria-hidden /> Free to join</li>
                  <li><Check size={14} aria-hidden /> No password: we e-mail you a code</li>
                  <li><Check size={14} aria-hidden /> Report and block on every profile</li>
                </ul>
              </div>
              <figure className="pub-hero__shot">
                {/* eslint-disable-next-line @next/next/no-img-element -- 4 KB static SVG drawing */}
                <img src="/art/hero-home.svg" width={440} height={340} alt="Example: an event card with a date, an I'm going button and people who want company" fetchPriority="high" />
                <figcaption>Example</figcaption>
              </figure>
            </div>
            <nav className="pub-quick-grid" aria-label="Ways to meet people">
              {plans.map(([Icon, href, label, detail]) => (
                <Link className="pub-quick-card" href={href} key={href}>
                  <span><Icon size={20} aria-hidden /></span>
                  <b>{label}</b>
                  <small>{detail}</small>
                  <ChevronRight size={16} aria-hidden />
                </Link>
              ))}
            </nav>
            <div className="pub-more">
              <Link href="/nightlife">Nightlife</Link>
              <Link href="/discover">Discover all</Link>
            </div>
          </section>
          <section className="pub-side" aria-label="Log in">
            <div className="pub-panel" id="join" tabIndex={-1}>
              <h2>Join free or log in</h2>
              <p>
                Save events and join plans with one account. No password needed.
              </p>
              <CodeSignIn
                next={next}
                oauthProviders={oauthProviders}
                initialError={error}
              />
            </div>
            <Link className="pub-browse" href="/events">
              Browse events without an account
            </Link>
          </section>
        </div>
          <Suspense
            fallback={
              <div className="pub-panel pub-skel" role="status">
                <div className="mdp-shimmer pub-skel__bar" style={{ width: "45%" }} />
                <div className="pub-skel__grid">
                  <div className="mdp-shimmer pub-skel__tile" />
                  <div className="mdp-shimmer pub-skel__tile" />
                  <div className="mdp-shimmer pub-skel__tile" />
                  <div className="mdp-shimmer pub-skel__tile" />
                </div>
              </div>
            }
          >
            {children}
          </Suspense>
        <Link className="pub-ideas" href="/ideas">
          <span className="pub-ideas__ico" aria-hidden="true"><Lightbulb size={24} /></span>
          <span>
            <b>Not sure what to do?</b>
            <small>Get date and outing ideas matched to real events and places in your city. No account needed.</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <nav className="pub-cities" aria-label="Things to do by city">
          <Link href="/things-to-do">
            <MapPin size={20} aria-hidden />
            Things to do <ChevronRight size={18} aria-hidden />
          </Link>
          {POPULAR_CITIES.map(([slug, name]) => (
            <Link key={slug} href={thingsToDoHref(slug)}>
              {name}
            </Link>
          ))}
        </nav>
        <section className="pub-panel pub-faq" aria-labelledby="questions">
          <h2 id="questions">Before you join</h2>
          {LANDING_FAQ.map((f) => {
            const [before, after = ""] = f.a.split("{link}");
            return (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>
                  {before}
                  {"link" in f && <Link href={f.link.href}>{f.link.label}</Link>}
                  {after}
                </p>
              </details>
            );
          })}
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
