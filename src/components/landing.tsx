"use client";
import { PublicBar } from "./public-bar";
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import {
  Check,
  ChevronRight,
  MapPin,
  Lightbulb,
} from "lucide-react";
import { oauthErrorMessage, oauthNext } from "@/lib/auth-messages";
import { PublicFooter } from "./public/kit";
import "@/app/landing.css";
import "./onboarding/start-page.css";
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
  return (
    <div className="pub-home">
      <PublicBar active="home" />
      <main id="main-content">
        <section className="pub-hero sp-hero" aria-label="Welcome to Meet-Date-Party">
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized AVIF, the largest paint of the page */}
          <img className="pub-hero__photo" src="/photos/hero-hands-1600.avif" srcSet="/photos/hero-hands-800.avif 800w, /photos/hero-hands-1600.avif 1600w" sizes="100vw" alt="" fetchPriority="high" />
          <div className="pub-hero__copy">
            <h1>Go out. Meet someone.</h1>
            <p>Find what&apos;s on in your city, and the people who want to go too.</p>
            <form className="pub-find" action="/events" method="get" role="search" aria-label="Find events">
              <label>
                <span>What</span>
                <input name="q" type="search" placeholder="Concerts, parties, food" maxLength={80} />
              </label>
              <label>
                <span>Where</span>
                <select name="city" defaultValue="">
                  <option value="">Near me</option>
                  {POPULAR_CITIES.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
                </select>
              </label>
              <label>
                <span>When</span>
                <select name="preset" defaultValue="weekend">
                  <option value="tonight">Tonight</option>
                  <option value="weekend">This weekend</option>
                  <option value="this-week">This week</option>
                  <option value="upcoming">Any time</option>
                </select>
              </label>
              <button type="submit">Find plans</button>
            </form>
            <div className="pub-hero__row">
              <a className="pub-hero__cta" href="#join">Join free</a>
              <ul className="pub-hero__facts" aria-label="Good to know">
                <li><Check size={16} aria-hidden /> No password needed</li>
                <li><Check size={16} aria-hidden /> Dating is optional, 18+</li>
              </ul>
            </div>
          </div>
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
        <section className="pub-join" aria-label="Log in">
          <div className="pub-join__copy">
            <h2>Your next night out starts here</h2>
            <Link className="pub-browse" href="/events">Browse events without an account</Link>
          </div>
          <div className="pub-panel" id="join" tabIndex={-1}>
            <h2>Join free or log in</h2>
            <p>Save events and join plans with one account.</p>
            <CodeSignIn next={next} oauthProviders={oauthProviders} initialError={error} />
          </div>
        </section>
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
