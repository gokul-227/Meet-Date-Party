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
} from "lucide-react";
import { LEGAL_LINKS } from "@/lib/legal";
import { oauthErrorMessage, oauthNext } from "@/lib/auth-messages";
import { DatingHeroArt, HeroCityPartyArt } from "./artwork/illustrations";
import { CodeSignIn } from "./account/code-sign-in";
import { ThemeToggle } from "./ui/theme";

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
        <aside className="pub-rail">
          <h2>Explore</h2>
          <nav aria-label="Explore">
            {plans.map(([Icon, href, label, detail]) => (
              <Link key={href} href={href}>
                <span>
                  <Icon size={21} aria-hidden />
                </span>
                <div>
                  <strong>{label}</strong>
                  <small>{detail}</small>
                </div>
              </Link>
            ))}
          </nav>
          <nav className="pub-cities" aria-label="Popular cities">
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
        </aside>
        <div className="pub-feed">
          <section className="pub-hero mdp-grad-animated" aria-label="Welcome to Meet-Date-Party">
            <div className="pub-hero__copy">
              <span className="pub-hero__kicker">
                <Sparkles size={14} aria-hidden /> Events · Communities · Dating
              </span>
              <h1>Make plans in your city</h1>
              <p>
                Discover real events tonight, join active communities, and meet people who want to go out too.
              </p>
              <div className="pub-hero__actions">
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
              <HeroCityPartyArt />
            </div>
          </section>
          <section className="pub-quick-start" aria-labelledby="quick-start-title">
            <div className="pub-section-heading"><div><span className="pub-home-kicker">Start exploring</span><h2 id="quick-start-title">What would you like to do?</h2></div><Link href="/discover">See all ways to meet people <ChevronRight size={17} /></Link></div>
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
        </div>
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
          <section className="pub-panel pub-perks" aria-labelledby="pub-perks-h">
            <h2 id="pub-perks-h">What you can do for free</h2>
            <ul>
              <li><span style={{ background: "linear-gradient(135deg,#0866ff,#38bdf8)" }}><CalendarDays size={18} aria-hidden /></span>Save events and get reminders</li>
              <li><span style={{ background: "linear-gradient(135deg,#31a24c,#00a3a3)" }}><UsersRound size={18} aria-hidden /></span>Join city communities and chats</li>
              <li><span style={{ background: "linear-gradient(135deg,#8b5cf6,#e4405f)" }}><Music2 size={18} aria-hidden /></span>Find nightlife, bars and clubs</li>
              <li><span style={{ background: "linear-gradient(135deg,#f7b928,#ff7a00)" }}><Compass size={18} aria-hidden /></span>Make a plan and invite others</li>
            </ul>
          </section>
          <Link className="pub-promo" href="/dating">
            <DatingHeroArt />
            <strong>Meet someone who likes the same things</strong>
            <span>Explore dating <ChevronRight size={16} aria-hidden /></span>
          </Link>
          <footer>
            <nav aria-label="Legal">
              <Link href="/discover">Discover</Link>
              <Link href="/events">Events</Link>
              <Link href="/communities">Communities</Link>
              <Link href="/pricing">Pricing</Link>
              {LEGAL_LINKS.map((l) => (
                <Link key={l.href} href={l.href}>
                  {l.label}
                </Link>
              ))}
            </nav>
            <p>Meet-Date-Party © {new Date().getFullYear()}</p>
            <ThemeToggle />
          </footer>
        </section>
      </main>
    </div>
  );
}
