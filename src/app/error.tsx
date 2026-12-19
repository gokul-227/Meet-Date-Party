"use client";
import Link from "next/link";
import { captureClientError } from "@/lib/sentry-client";
import { useEffect } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { PublicBar } from "@/components/public-bar";
import { RecoveryLinks } from "./recovery-links";
import "./public-pages.css";

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  // CODE-016: report route-segment render errors (server errors arrive with only a digest; onRequestError has the rest).
  useEffect(() => {
    captureClientError(error);
  }, [error]);
  return (
    <>
      <PublicBar />
      <main className="recovery" id="main-content">
        <section
          className="recovery-panel"
          role="alert"
          aria-labelledby="state-title"
        >
          <span className="recovery-icon" aria-hidden="true">
            <TriangleAlert size={26} />
          </span>
          <p className="recovery-code">Something went wrong</p>
          <h1 id="state-title">We couldn&apos;t load this page</h1>
          <p>Check your connection and try again.</p>
          <div className="recovery-actions">
            <button type="button" onClick={retry}>
              <RefreshCw size={18} aria-hidden="true" />
              Try again
            </button>
            <Link href="/">Back to home</Link>
          </div>
        </section>
        <RecoveryLinks />
      </main>
    </>
  );
}
