import Link from "next/link";
import {
  CalendarDays,
  Compass,
  Heart,
  House,
  Menu,
  Search,
  UsersRound,
} from "lucide-react";
import { PublicBarAccount } from "./public-bar-account";
import "@/app/public-pages.css";
import { BrandLogo } from "@/components/ui/brand-logo";

// Same sections, order and names as the app's own tab bar (social-shell.tsx), so the navigation does not change
// when a visitor moves between a public page and the app. "Menu" opens the list of every feature, help included.
const tabs = [
  ["home", "/", "Home", House],
  ["events", "/events", "Events", CalendarDays],
  ["dating", "/dating/discover", "Dating", Heart],
  ["groups", "/communities", "Communities", UsersRound],
  ["discover", "/discover", "Discover", Compass],
  ["menu", "/everything", "Menu", Menu],
] as const;

export function PublicBar({
  active,
  signedIn,
  returnTo,
}: {
  active?: "home" | "events" | "dating" | "legal";
  /** Leave out when the page cannot know; the bar then asks the browser. */
  signedIn?: boolean;
  /** Optional same-origin path to return to after joining or logging in. */
  returnTo?: string;
}) {
  const nextQuery =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") && returnTo !== "/"
      ? `?next=${encodeURIComponent(returnTo)}`
      : "";
  return (
    <>
      <a className="mdp-skip" href="#main-content">
        Skip to main content
      </a>
      <header className="pub-bar">
        <div>
          <Link
            className="pub-brand"
            href="/"
            aria-label="Meet-Date-Party home"
          >
            <BrandLogo />
            <span className="pub-brand__word">Meet-Date-Party</span>
          </Link>
          <form action="/discover/search" role="search">
            <button aria-label="Search">
              <Search size={20} aria-hidden />
            </button>
            <input
              name="q"
              aria-label="Search Meet-Date-Party"
              placeholder="Search"
            />
          </form>
          <Link
            href="/discover/search"
            className="pub-round pub-search"
            aria-label="Search"
          >
            <Search size={20} aria-hidden />
          </Link>
        </div>
        <nav aria-label="Site">
          {tabs.map(([id, href, name, Icon]) => (
            <Link
              key={id}
              href={href}
              title={name}
              aria-label={id === "groups" ? "Groups and communities" : id === "menu" ? "Menu: explore everything, help and about" : name}
              aria-current={active === id ? "location" : undefined}
            >
              <Icon aria-hidden size={25} />
              <span>
                {id === "groups" ? "Groups" : name}
              </span>
            </Link>
          ))}
        </nav>
        <PublicBarAccount signedIn={signedIn} home={active === "home"} nextQuery={nextQuery} returnHere={active !== "legal"} />
      </header>
    </>
  );
}
