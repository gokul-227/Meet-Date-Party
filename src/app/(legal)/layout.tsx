import Link from "next/link";
import "./legal.css";
import { LEGAL_LINKS } from "@/lib/legal";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="legal-page" id="main-content">
      <header className="legal-top">
        <Link href="/">Meet-Date-Party</Link>
        <Link href="/events">Explore events</Link>
      </header>
      {children}
      <footer className="legal-foot">
        {LEGAL_LINKS.map((l) => (
          <Link key={l.href} href={l.href}>{l.label}</Link>
        ))}
        <span>© {new Date().getFullYear()} Meet-Date-Party</span>
      </footer>
    </main>
  );
}
