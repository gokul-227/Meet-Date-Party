"use client";
import Link from "next/link";
import { captureClientError } from "@/lib/sentry-client";
import { useEffect } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // CODE-016: report route-segment render errors (server errors arrive with only a digest; onRequestError has the rest).
  useEffect(() => {
    captureClientError(error);
  }, [error]);
  return (
    <main className="standalone-state" id="main-content">
      <section className="state-card" role="alert" aria-labelledby="state-title">
        <span className="state-icon" aria-hidden="true">
          <TriangleAlert size={40} />
        </span>
        <p className="state-code">Something went wrong</p>
        <h1 id="state-title">We couldn&apos;t load this page</h1>
        <p>Your changes haven&apos;t been submitted. Try again in a moment.</p>
        <div className="state-actions">
          <Button variant="primary" size="lg" icon={<RefreshCw size={18} />} onClick={reset}>
            Try again
          </Button>
          <Button size="lg" href="/">
            Back to home
          </Button>
        </div>
        <Link className="state-brand" href="/">
          Meet-Date-Party
        </Link>
      </section>
    </main>
  );
}
