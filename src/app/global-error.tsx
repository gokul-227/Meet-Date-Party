"use client";
import Link from "next/link";
import { captureClientError } from "@/lib/sentry-client";
import { useEffect } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { CONTACT_EMAIL } from "@/lib/legal";
import "./globals.css";
import "./public-pages.css";
import { BrandLogo } from "@/components/ui/brand-logo";

// Last-resort boundary for errors in the root layout itself (must render its own <html>).
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    captureClientError(error);
  }, [error]);
  return (
    <html lang="en">
      <body>
        <Link className="recovery-brand" href="/">
          <BrandLogo size={32} />{" "}
          Meet-Date-Party
        </Link>
        <main className="recovery recovery-root" id="main-content">
          <section
            className="recovery-panel"
            role="alert"
            aria-labelledby="state-title"
          >
            <span className="recovery-icon" aria-hidden="true">
              <TriangleAlert size={26} />
            </span>
            <p className="recovery-code">Something went wrong</p>
            <h1 id="state-title">Meet-Date-Party couldn&apos;t load</h1>
            <p>
              Please try again in a moment. If it keeps happening, write to{" "}
              <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>.
            </p>
            <div className="recovery-actions">
              <button type="button" onClick={retry}>
                <RefreshCw size={18} /> Try again
              </button>
              <Link href="/">Go to the homepage</Link>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
