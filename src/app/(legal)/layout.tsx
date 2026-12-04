import Link from "next/link";
import { CalendarDays } from "lucide-react";
import "./legal.css";
import { LEGAL_LINKS } from "@/lib/legal";
import { LegalNav } from "./legal-nav";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="legal-shell">
      <header className="legal-top">
        <Link className="legal-brand" href="/">
          Meet-Date-Party
        </Link>
        <Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/events">
          <CalendarDays size={16} aria-hidden="true" /> Explore events
        </Link>
      </header>
      <div className="legal-body">
        <LegalNav />
        <main className="legal-page" id="main-content">
          {children}
          <footer className="legal-foot">
            {LEGAL_LINKS.map((l) => (
              <Link key={l.href} href={l.href}>
                {l.label}
              </Link>
            ))}
            <span>© {new Date().getFullYear()} Meet-Date-Party</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
