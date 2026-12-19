import Link from "next/link";
import { PublicBar } from "@/components/public-bar";
import "../public-pages.css";
import { LEGAL_LINKS } from "@/lib/legal";
import { LegalNav } from "./legal-nav";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="legal-shell">
      <PublicBar active="legal" />
      <div className="legal-body">
        <LegalNav />
        <main className="legal-page" id="main-content">
          {children}
          <footer className="legal-foot">
            <Link href="/pricing">Pricing</Link>
            <Link href="/things-to-do">Things to do</Link>
            <Link href="/cities">Cities</Link>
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
