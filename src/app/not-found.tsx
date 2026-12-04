import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="standalone-state" id="main-content">
      <section className="state-card" aria-labelledby="state-title">
        <span className="state-icon" aria-hidden="true">
          <Compass size={40} />
        </span>
        <p className="state-code">Error 404</p>
        <h1 id="state-title">This page isn&apos;t available</h1>
        <p>The link may be broken, or the page may have been removed. Check that the link is correct.</p>
        <div className="state-actions">
          <Button variant="primary" size="lg" href="/home">
            Go to home
          </Button>
          <Button size="lg" href="/events">
            Explore events
          </Button>
        </div>
        <Link className="state-brand" href="/">
          Meet-Date-Party
        </Link>
      </section>
    </main>
  );
}
