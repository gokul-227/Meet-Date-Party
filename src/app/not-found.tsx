import Link from "next/link";
import { CalendarDays, Compass, Heart, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { PublicBar } from "@/components/public-bar";
import { pendingViewer } from "@/lib/security";
import { RecoveryLinks } from "./recovery-links";
import "./public-pages.css";

// 404s must not inherit the home page's canonical or "index, follow" from the root layout.
export const metadata: Metadata = {
  title: "Page not found",
  description:
    "This page isn't available. The link may be broken, or the page may have been removed.",
  robots: { index: false, follow: true },
  alternates: { canonical: null },
};

export default async function NotFound() {
  const viewer = await pendingViewer().catch(() => null);
  return (
    <>
      <PublicBar signedIn={!!viewer} />
      <main className="recovery" id="main-content">
        <section className="recovery-panel" aria-labelledby="state-title">
          <svg className="recovery-art" viewBox="0 0 280 150" role="img" aria-label="A colorful map with nearby places to explore"><rect x="10" y="10" width="260" height="130" rx="25" fill="#dce9ff"/><path d="M35 105 85 48l45 44 45-58 70 72" fill="none" stroke="#31a24c" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/><circle cx="85" cy="48" r="17" fill="#0866ff" stroke="white" strokeWidth="6"/><circle cx="175" cy="34" r="17" fill="#e4405f" stroke="white" strokeWidth="6"/><path d="m135 24 6 11 12 2-9 8 2 12-11-6-10 6 2-12-9-8 12-2z" fill="#ffb928"/></svg>
          <span className="recovery-icon" aria-hidden="true">
            <Compass size={26} />
          </span>
          <p className="recovery-code">Error 404</p>
          <h1 id="state-title">This page isn&apos;t available</h1>
          <p>
            The link may be broken, or the page may have been removed. Check
            that the link is correct.
          </p>
          <div className="recovery-actions">
            <Link href="/home">Go to home</Link>
            <Link href="/events">Explore events</Link>
          </div>
        </section>
        <aside className="recovery-links-panel"><h2>Explore Meet-Date-Party</h2><p>Browse real listings and find your next plan.</p><RecoveryLinks /><nav aria-label="Explore"><Link href="/communities"><UsersRound size={18}/> Communities</Link><Link href="/dating/discover"><Heart size={18}/> Meet people</Link><Link href="/events"><CalendarDays size={18}/> Events</Link></nav></aside>
      </main>
    </>
  );
}
