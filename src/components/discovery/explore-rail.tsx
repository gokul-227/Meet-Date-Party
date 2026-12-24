// Right column for Events, Nightlife and other listing pages: shortcuts and cities. Links only, no counts.
import Link from "next/link";
import { CalendarPlus, Globe2, Heart, Martini, Music2, UsersRound } from "lucide-react";

import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import "@/components/hubs/hubs.css";

const LINKS = [
  [Music2, "/nightlife", "Nightlife"],
  [Martini, "/venues", "Bars, clubs and places"],
  [UsersRound, "/communities", "Communities"],
  [Heart, "/dating/discover", "Dating"],
  [Globe2, "/cities", "Browse cities"],
] as const;

export function ExploreRail() {
  return (
    <aside className="hub-right-rail ev-side" aria-label="Explore more">
      <div className="hub-rail-promo">
        <h3>Hosting something?</h3>
        <p>List your event for free and invite people nearby.</p>
        <Link className="hub-btn hub-btn--white" href="/events/new"><CalendarPlus size={16} aria-hidden /> Add your event</Link>
      </div>
      <section className="hub-rail-card">
        <h3>Explore more</h3>
        <nav className="hub-rail-links" aria-label="Shortcuts">
          {LINKS.map(([Icon, href, label]) => (
            <Link key={href} href={href}>
              <span className="hub-rail-ico"><Icon size={16} aria-hidden /></span>
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </section>
      <section className="hub-rail-card">
        <h3>Things to do by city</h3>
        <div className="hub-rail-cities">
          {POPULAR_CITIES.map(([slug, name]) => <Link key={slug} className="hub-rail-city" href={thingsToDoHref(slug)}>{name}</Link>)}
        </div>
      </section>
    </aside>
  );
}
