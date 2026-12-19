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
  UsersRound,
} from "lucide-react";
import { LEGAL_LINKS } from "@/lib/legal";
import { oauthErrorMessage, oauthNext } from "@/lib/auth-messages";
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
          <h2>Make plans in your city</h2>
          <Suspense
            fallback={
              <p className="pub-panel" role="status">
                Loading events and cities…
              </p>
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
