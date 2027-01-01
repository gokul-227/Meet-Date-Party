import Link from "next/link";
import { connection } from "next/server";
import { PublicBar } from "@/components/public-bar";
import "../public-pages.css";
import { LEGAL_LINKS } from "@/lib/legal";
import { LegalNav } from "./legal-nav";

export default async function LegalLayout({ children }: { children: React.ReactNode }) {
  // Rendered per request so Next can put the request's CSP nonce on its scripts (src/lib/csp.ts); anonymous copies
  // are still shared by the edge cache (src/lib/edge-cache.ts).
  await connection();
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
