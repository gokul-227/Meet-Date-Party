// Server-rendered top bar for public SEO pages (legal, things-to-do). It mirrors the app shell's
// header (brand mark + word, search pill, round icon buttons) without client JS, so these pages
// stay static while looking like the rest of the product (LIVE-016).
import Link from "next/link";
import { CalendarDays, Heart, Search } from "lucide-react";

export function PublicHeader() {
  return (
    <>
      <a className="mdp-skip" href="#main-content">
        Skip to main content
      </a>
      <header className="ui-pubbar">
        <Link className="ui-pubbar__brand" href="/" aria-label="Meet-Date-Party home">
          <span className="ui-pubbar__mark" aria-hidden="true">
            <Heart size={20} fill="currentColor" strokeWidth={0} />
          </span>
          <span className="ui-pubbar__word">Meet-Date-Party</span>
        </Link>
        <form className="ui-pubbar__search" action="/discover/search" role="search">
          <Search size={16} aria-hidden="true" />
          <input aria-label="Search Meet-Date-Party" name="q" placeholder="Search Meet-Date-Party" />
        </form>
        <nav className="ui-pubbar__right" aria-label="Site">
          <Link className="ui-pubbar__round ui-pubbar__search-link" href="/discover/search" aria-label="Search">
            <Search size={20} aria-hidden="true" />
          </Link>
          <Link className="ui-pubbar__round" href="/events" aria-label="Explore events" title="Explore events">
            <CalendarDays size={20} aria-hidden="true" />
          </Link>
          <Link className="ui-btn ui-btn--secondary ui-pubbar__login" href="/login">
            Log in
          </Link>
          <Link className="ui-btn ui-btn--primary ui-pubbar__login" rel="nofollow" href="/register">
            Join free
          </Link>
        </nav>
      </header>
    </>
  );
}
