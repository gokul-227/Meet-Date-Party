"use client";
import "@/components/hubs/hubs.css";
import { ErrorState } from "@/components/ui";

export default function CommunitiesError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mdp-main" id="main-content" style={{ maxWidth: 1180, margin: "0 auto", padding: 16 }}>
      <div className="hub-state-card">
        <ErrorState title="Could not load communities" onRetry={reset}>
          Something went wrong while loading communities. Please try again.
        </ErrorState>
      </div>
    </main>
  );
}
