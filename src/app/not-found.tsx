import Link from "next/link";
import { Compass } from "lucide-react";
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
          <svg className="recovery-art" viewBox="0 0 240 150" role="img" aria-labelledby="recovery-art-title">
            <title id="recovery-art-title">Colourful map with a misplaced pin</title>
            <path d="M18 112 72 77l42 22 48-48 59 20" fill="none" stroke="#8b5cf6" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M25 42h46M143 118h69" stroke="#31a24c" strokeWidth="8" strokeLinecap="round" />
            <circle cx="72" cy="77" r="13" fill="#ff7a00" /><circle cx="162" cy="51" r="16" fill="#0866ff" />
            <path d="M162 86c-14-19-22-29-22-41a22 22 0 1 1 44 0c0 12-8 22-22 41Z" fill="#e4405f" />
            <circle cx="162" cy="45" r="7" fill="white" />
          </svg>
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
        <RecoveryLinks />
      </main>
    </>
  );
}
