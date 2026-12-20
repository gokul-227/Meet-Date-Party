// Signed-out view of a shared outing link. Facts only, no people (src/lib/outing-preview.ts).
import Link from "next/link";
import { CalendarDays, MapPin, Ticket, UsersRound } from "lucide-react";
import { FriendsOutArt } from "@/components/artwork/scenes";
import { AuthGateProvider, GateButton, GatePrompts } from "@/components/auth-gate";
import { PublicBar } from "@/components/public-bar";
import { PublicFooter } from "@/components/public/kit";
import { ShareButton } from "@/components/share/share-button";
import { ideasHref } from "@/lib/ideas";
import { outingWhen, type OutingPreview } from "@/lib/outing-preview";
import { thingsToDoHref } from "@/lib/things-to-do";
import "@/app/public-kit.css";
import "@/app/join/join.css";

export function OutingPreviewPage({ outing: o }: { outing: OutingPreview }) {
  const path = `/outings/${o.id}`;
  const full = o.status === "FULL" || o.places === 0;
  return (
    <AuthGateProvider signedIn={false}>
      <div className="pk">
        <PublicBar active="events" signedIn={false} returnTo={path} />
        <main className="pk-main" id="main-content">
          <GatePrompts />
          <section className="pk-hero join-hero" aria-labelledby="outing-h">
            <div className="pk-hero__copy">
              <p className="pk-hero__kicker">You are invited to an outing</p>
              <h1 id="outing-h">{o.title}</h1>
              <ul className="join-facts">
                <li>
                  <CalendarDays size={20} aria-hidden="true" /> {outingWhen(o)}
                </li>
                <li>
                  <MapPin size={20} aria-hidden="true" />{" "}
                  {o.venue ? (
                    <span>
                      <Link href={`/venues/${o.venue.slug}`}>{o.venue.name}</Link>, {o.city.name}
                    </span>
                  ) : (
                    o.city.name
                  )}
                </li>
                {o.event && (
                  <li>
                    <Ticket size={20} aria-hidden="true" />
                    <span>
                      For <Link href={`/events/${o.event.slug}`}>{o.event.title}</Link>
                    </span>
                  </li>
                )}
                <li>
                  <UsersRound size={20} aria-hidden="true" /> {full ? "Full right now" : `${o.places} of ${o.maxSize} places free`}
                </li>
              </ul>
              <div className="pk-actions">
                <GateButton action="go-together" title={`Sign up to join ${o.title}`} className="pk-btn pk-btn--white">
                  {full ? "Join free to see it" : "Ask to join"}
                </GateButton>
                <ShareButton className="pk-btn pk-btn--ghost" path={path} title={o.title} text={`Want to come along? ${o.title}, ${outingWhen(o)} in ${o.city.name}`} />
              </div>
              <p className="pk-hero__note">Free account. The host approves each request. Members and the group chat are visible after you sign in.</p>
            </div>
            <div className="pk-hero__art">
              <FriendsOutArt />
            </div>
          </section>
          {o.description && (
            <section className="pk-card" aria-labelledby="outing-about">
              <h2 id="outing-about" className="pk-card__title">
                The plan
              </h2>
              <p className="join-plan">{o.description}</p>
            </section>
          )}
          <section className="pk-card" aria-labelledby="outing-more">
            <h2 id="outing-more" className="pk-card__title">
              More in {o.city.name}
            </h2>
            <nav className="pk-chips pk-chips--brand" aria-labelledby="outing-more">
              <Link href={thingsToDoHref(o.city.slug)}>Things to do this week</Link>
              <Link href={ideasHref(o.city.slug)}>Date and outing ideas</Link>
              <Link href="/safety">Safety tips for meeting people</Link>
            </nav>
          </section>
        </main>
        <PublicFooter />
      </div>
    </AuthGateProvider>
  );
}
