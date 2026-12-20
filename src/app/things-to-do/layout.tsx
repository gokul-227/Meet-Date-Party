// Shell for the server-rendered "things to do" landing pages: top bar, content column and a footer with
// popular cities and topics. Tokens and primitives only (docs/design/REDESIGN.md), so both themes work.
import Link from "./guide-link";
import { PublicBar } from "@/components/public-bar";
import { CalendarDays, Lightbulb, Map, MapPin, Plus, Ticket } from "lucide-react";
import { PublicFooter } from "@/components/public/kit";
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import { AuthGateProvider, GatePrompts } from "@/components/auth-gate";
import "../public-pages.css";
import "./guides.css";

export default function ThingsToDoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGateProvider>
      <div className="ttd-shell">
        <PublicBar active="events" />
        <div className="ttd-body">
          <aside className="ttd-rail">
            <nav aria-label="Event guides">
              <Link href="/things-to-do">
                <CalendarDays aria-hidden="true" />
                This week
              </Link>
              <Link href="/events">
                <Ticket aria-hidden="true" />
                Browse events
              </Link>
              <Link href="/ideas">
                <Lightbulb aria-hidden="true" />
                Date and outing ideas
              </Link>
              <Link href="/cities">
                <Map aria-hidden="true" />
                Find a city
              </Link>
              <Link href="/events/new">
                <Plus aria-hidden="true" />
                Add an event
              </Link>
            </nav>
            <nav aria-label="Popular cities">
              <h2>Popular cities</h2>
              <ul>
                {POPULAR_CITIES.map(([slug, name]) => (
                  <li key={slug}>
                    <Link href={thingsToDoHref(slug)}>
                      <MapPin aria-hidden="true" />
                      {name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
          <main className="ttd-main" id="main-content">
            <GatePrompts />
            {children}
          </main>
        </div>
        <PublicFooter />
      </div>
    </AuthGateProvider>
  );
}
