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
          {/* eslint-disable-next-line @next/next/no-img-element -- 2 KB static SVG drawing */}
          <img className="recovery-art" src="/art/head-places.svg" width={320} height={200} alt="" aria-hidden="true" />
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
