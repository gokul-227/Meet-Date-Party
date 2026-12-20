"use client";
import { PublicBar } from "./public-bar";
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronRight,
  MapPin,
  Handshake,
  Heart,
  Sparkles,
  UsersRound,
  Music2,
  Compass,
  Lightbulb,
} from "lucide-react";
import { oauthErrorMessage, oauthNext } from "@/lib/auth-messages";
import { FriendsOutArt } from "./artwork/scenes";
import { PublicFooter } from "./public/kit";
import "@/app/landing.css";
import { CodeSignIn } from "./account/code-sign-in";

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
            <div className="pub-hero__copy">
              <span className="pub-hero__kicker">
                <Sparkles size={14} aria-hidden /> Events · Communities · Dating
              </span>
              <h1>Make plans in your city</h1>
              <p>
                Discover real events tonight, join local communities, and meet people who want to go out too.
              </p>
              <div className="pub-hero__actions">
                {/* The form sits beside the hero on wide screens and below it on phones. */}
                <a className="pub-hero__btn pub-hero__btn--primary pub-hero__join" href="#join">
                  Join free
                </a>
                <Link className="pub-hero__btn pub-hero__btn--primary" href="/events">
                  <CalendarDays size={18} aria-hidden /> Explore events
                </Link>
                <Link className="pub-hero__btn" href="/communities">
                  <UsersRound size={18} aria-hidden /> Communities
                </Link>
                <Link className="pub-hero__btn" href="/nightlife">
                  <Music2 size={18} aria-hidden /> Nightlife
                </Link>
                <Link className="pub-hero__btn" href="/discover">
                  <Compass size={18} aria-hidden /> Discover
                </Link>
              </div>
            </div>
            <div className="pub-hero__art">
              <FriendsOutArt />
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
          <section className="pub-quick-start" aria-labelledby="quick-start-title">
            <div className="pub-section-heading"><h2 id="quick-start-title">What would you like to do?</h2><Link href="/discover">See all ways to meet people <ChevronRight size={17} /></Link></div>
            <div className="pub-quick-grid">{plans.map(([Icon, href, label, detail], i) => <Link className={`pub-quick-card pub-quick-card-${i}`} href={href} key={href}><span aria-hidden="true"><Icon size={22} /></span><b>{label}</b><small>{detail}</small><ChevronRight size={17} aria-hidden="true" /></Link>)}</div>
          </section>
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
      </main>
      <PublicFooter />
    </div>
  );
}
