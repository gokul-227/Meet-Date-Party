// Right column for Events, Nightlife and other listing pages: shortcuts and cities. Links only, no counts.
import Link from "next/link";
import { CalendarPlus, Globe2, Heart, Martini, Music2, UsersRound } from "lucide-react";
import { EventsHeroArt } from "@/components/artwork/illustrations";
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import "@/components/hubs/hubs.css";

const LINKS = [
  [Music2, "/nightlife", "Nightlife", "linear-gradient(135deg, #8b5cf6, #e4405f)"],
  [Martini, "/venues", "Bars, clubs and places", "linear-gradient(135deg, #f7b928, #ff7a00)"],
  [UsersRound, "/communities", "Communities", "linear-gradient(135deg, #31a24c, #00a3a3)"],
  [Heart, "/dating/discover", "Dating", "linear-gradient(135deg, #e4405f, #ff7a00)"],
  [Globe2, "/cities", "Browse cities", "linear-gradient(135deg, #0284c7, #00a3a3)"],
] as const;

export function ExploreRail() {
  return (
    <aside className="hub-right-rail ev-side" aria-label="Explore more">
      <div className="hub-rail-promo">
        <div className="hub-rail-promo__art"><EventsHeroArt /></div>
        <h3>Hosting something?</h3>
        <p>List your event for free and invite people nearby.</p>
        <Link className="hub-btn hub-btn--white" href="/events/new"><CalendarPlus size={16} aria-hidden /> Add your event</Link>
      </div>
      <section className="hub-rail-card">
        <h3>Explore more</h3>
        <nav className="hub-rail-links" aria-label="Shortcuts">
          {LINKS.map(([Icon, href, label, background]) => (
            <Link key={href} href={href}>
              <span className="hub-rail-ico" style={{ background }}><Icon size={16} aria-hidden /></span>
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
