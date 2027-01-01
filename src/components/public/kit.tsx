// Shared building blocks of the signed-out pages: the closing sign-up band and the site footer.
// Server- and client-safe. Copy stays factual: no user counts, ratings or testimonials.
import { LINKEDIN_URL } from "@/lib/legal";
import { FooterUpdates } from "@/components/footer-updates";
import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL_LINKS } from "@/lib/legal";

const HELP_LINKS = new Set<string>(["/help", "/support", "/safety", "/community-guidelines", "/accessibility"]);
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import { ThemeToggle } from "@/components/ui/theme";
import { JoinActions } from "./join-actions";
import "@/app/public-kit.css";
import { BrandLogo } from "@/components/ui/brand-logo";

/** `?next=` for /register and /login; only same-origin paths are accepted. */
export const nextQuery = (path?: string) =>
  path && path.startsWith("/") && !path.startsWith("//") && path !== "/" ? `?next=${encodeURIComponent(path)}` : "";

export function JoinBand({ title, children, next }: { title: string; children: ReactNode; next?: string }) {
  const q = nextQuery(next);
  return (
    <section className="pk-band" aria-label={title}>
      <div className="pk-band__copy">
        <h2>{title}</h2>
        <p>{children}</p>
        <JoinActions query={q} />
      </div>
    </section>
  );
}

const COLUMNS: [title: string, links: readonly (readonly [href: string, label: string])[]][] = [
  [
    "Go out",
    [
      ["/discover", "Discover"],
      ["/events", "Events"],
      ["/things-to-do", "Things to do"],
      ["/ideas", "Date and outing ideas"],
      ["/nightlife", "Nightlife"],
      ["/cities", "Cities"],
    ],
  ],
  [
    "Meet people",
    [
      ["/communities", "Communities"],
      ["/go-together", "Outings"],
      ["/dating", "Dating"],
      ["/creators", "Creators"],
      ["/pricing", "Pricing"],
    ],
  ],
  ["Popular cities", POPULAR_CITIES.slice(0, 6).map(([slug, name]) => [thingsToDoHref(slug), name] as const)],
  ["Help and safety", LEGAL_LINKS.filter((l) => HELP_LINKS.has(l.href)).map((l) => [l.href, l.label] as const)],
  ["Company and legal", LEGAL_LINKS.filter((l) => !HELP_LINKS.has(l.href)).map((l) => [l.href, l.label] as const)],
];

export function PublicFooter() {
  return (
    <footer className="pk-foot">
      <div className="pk-foot__in">
        <div className="pk-foot__brand">
          <span className="pk-foot__logo">
            <BrandLogo size={32} /> Meet-Date-Party
          </span>
          <p>Local events, communities, outings and optional dating in one account. Free during launch.</p>
          <ThemeToggle />
          <FooterUpdates />
        </div>
        {COLUMNS.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>
              {links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href}>{label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className="pk-foot__legal">© {new Date().getFullYear()} Meet-Date-Party · <a href={LINKEDIN_URL} target="_blank" rel="noopener">LinkedIn<span className="sr-only"> (opens in a new tab)</span></a></p>
    </footer>
  );
}
