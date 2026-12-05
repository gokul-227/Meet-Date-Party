// Shell for the server-rendered "things to do" landing pages: top bar, content column and a footer with
// popular cities and topics. Tokens and primitives only (docs/design/REDESIGN.md), so both themes work.
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme";
import { LEGAL_LINKS } from "@/lib/legal";
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import { AuthGateProvider, GatePrompts } from "@/components/auth-gate";
import "./things-to-do.css";

export default function ThingsToDoLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGateProvider>
    <div className="ttd-shell">
      <header className="ttd-top">
        <Link className="ttd-brand" href="/">
          Meet-Date-Party
        </Link>
        <Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/events">
          <CalendarDays size={16} aria-hidden="true" /> Explore events
        </Link>
      </header>
      <main className="ttd-main" id="main-content">
        <GatePrompts />
        {children}
      </main>
      <footer className="ttd-foot">
        <nav aria-label="Popular cities">
          <h2>Popular cities</h2>
          <ul>
            {POPULAR_CITIES.map(([slug, name]) => (
              <li key={slug}>
                <Link href={thingsToDoHref(slug)}>Things to do in {name}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ttd-foot__row">
          <Link href="/things-to-do">Things to do</Link>
          <Link href="/events">Events</Link>
          <Link href="/cities">Cities</Link>
          {LEGAL_LINKS.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
          <span>© {new Date().getFullYear()} Meet-Date-Party</span>
          <ThemeToggle />
        </div>
      </footer>
    </div>
    </AuthGateProvider>
  );
}
