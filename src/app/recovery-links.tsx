import {
  CalendarDays,
  ChevronRight,
  Compass,
  LifeBuoy,
  UsersRound,
} from "lucide-react";
import Link from "next/link";

const destinations = [
  ["/events", "Browse events", CalendarDays],
  ["/things-to-do", "Find things to do by city", Compass],
  ["/communities", "Explore communities", UsersRound],
  ["/contact", "Contact support", LifeBuoy],
] as const;

export function RecoveryLinks() {
  return (
    <nav className="recovery-links" aria-label="Explore Meet-Date-Party">
      <h2>Explore Meet-Date-Party</h2>
      {destinations.map(([href, label, Icon]) => (
        <Link key={href} href={href}>
          <span>
            <Icon size={20} aria-hidden="true" />
          </span>
          {label}
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}
