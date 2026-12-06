"use client";
import Link from "next/link";
import { captureClientError } from "@/lib/sentry-client";
import { useEffect } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { CONTACT_EMAIL } from "@/lib/legal";
import "./globals.css";
import "./states.css";
import "@/components/ui/ui.css";

// Last-resort boundary for errors in the root layout itself (must render its own <html>).
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    captureClientError(error);
  }, [error]);
  return (
    <html lang="en">
      <body>
        <main className="standalone-state" id="main-content">
          <section className="state-card" role="alert" aria-labelledby="state-title">
            <span className="state-icon" aria-hidden="true">
              <TriangleAlert size={40} />
            </span>
            <p className="state-code">Something went wrong</p>
            <h1 id="state-title">We hit a snag</h1>
            <p>
              Please try again in a moment. If it keeps happening, write to{" "}
              <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>.
            </p>
            <div className="state-actions">
              <button type="button" className="ui-btn ui-btn--primary ui-btn--lg" onClick={reset}>
                <RefreshCw size={18} /> Try again
              </button>
              <Link className="ui-btn ui-btn--secondary ui-btn--lg" href="/">
                Go to the homepage
              </Link>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
