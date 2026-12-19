import Link from "next/link";
import {
  CalendarDays,
  CircleHelp,
  Compass,
  Heart,
  House,
  Search,
  UserRound,
  UsersRound,
} from "lucide-react";
import "@/app/public-pages.css";

const tabs = [
  ["home", "/", "Home", House],
  ["discover", "/discover", "Discover", Compass],
  ["events", "/events", "Events", CalendarDays],
  ["groups", "/communities", "Communities", UsersRound],
  ["legal", "/about", "About and help", CircleHelp],
] as const;

export function PublicBar({
  active,
  signedIn = false,
}: {
  active?: "home" | "events" | "legal";
  /** A signed-in member gets a way back into the app instead of sign-up and log-in links. */
  signedIn?: boolean;
}) {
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
            <span>
              <Heart size={23} fill="currentColor" aria-hidden />
            </span>
            Meet-Date-Party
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
              aria-label={name}
              aria-current={active === id ? "location" : undefined}
            >
              <Icon aria-hidden size={25} />
              <span>
                {id === "groups" ? "Groups" : id === "legal" ? "Help" : name}
              </span>
            </Link>
          ))}
        </nav>
        {signedIn ? (
          <div>
            <Link className="pub-login" href="/home">
              Open the app
            </Link>
          </div>
        ) : (
          <div>
            <Link
              className="pub-round pub-account"
              aria-label="Create an account"
              title="Create an account"
              href="/register"
            >
              <UserRound size={21} aria-hidden />
            </Link>
            <Link
              className="pub-login"
              href={active === "home" ? "#join" : "/login"}
            >
              Log in
            </Link>
          </div>
        )}
      </header>
    </>
  );
}
