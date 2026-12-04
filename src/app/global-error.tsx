"use client";
import Link from "next/link";
// Last-resort boundary for errors in the root layout itself (must render its own <html>).
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <main style={{ textAlign: "center", padding: 24 }}>
          <h1>Something went wrong.</h1>
          <p>Please try again in a moment. If it keeps happening, write to contact@meet-date-party.com.</p>
          <button onClick={reset} style={{ padding: "10px 18px", borderRadius: 999 }}>Try again</button>{" "}
          <Link href="/">Go to the homepage</Link>
        </main>
      </body>
    </html>
  );
}
