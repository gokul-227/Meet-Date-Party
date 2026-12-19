"use client";
// Non-blocking Facebook-style join card for signed-out visitors on public event, city, things-to-do, venue
// and organizer pages. Never blocks content, never invents user counts or activity.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Users } from "lucide-react";
import { GateButton, useAuthState } from "./provider";

export function JoinCard({
  signedIn: known,
  className = "",
}: {
  signedIn?: boolean;
  className?: string;
}) {
  const auth = useAuthState();
  const pathname = usePathname();
  const isSignedIn = known ?? auth.signedIn;
  const ready = known !== undefined ? true : auth.ready;
  if (!ready || isSignedIn) return null;
  // Same href on the server and the client (no hydration mismatch); the path alone is enough to come back.
  const nextHref = `/login?next=${encodeURIComponent(pathname || "/")}`;
  return (
    <aside
      className={`gate-join-card${className ? ` ${className}` : ""}`}
      aria-label="Join Meet-Date-Party"
    >
      <span className="gate-join-card__icon" aria-hidden="true">
        <Users size={20} />
      </span>
      <div className="gate-join-card__body">
        <p className="gate-join-card__title">
          Join Meet-Date-Party — it&apos;s free
        </p>
        <p className="gate-join-card__text">
          See who&apos;s going, get reminders and meet people going to the same
          events.
        </p>
        <div className="gate-join-card__actions">
          <GateButton
            action="other"
            title="Join Meet-Date-Party — it's free"
            className="ui-btn ui-btn--primary"
          >
            Sign up free
          </GateButton>
          <Link className="ui-btn ui-btn--secondary" href={nextHref}>
            Log in
          </Link>
        </div>
      </div>
    </aside>
  );
}
