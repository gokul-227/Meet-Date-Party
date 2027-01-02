// The four ways to go out, on the signed-out start page right under this week's events. No client code.
import Link from "next/link";
import { Heart } from "lucide-react";

export function StartWays() {
  return (
    <section className="pub-ways" aria-labelledby="pub-ways-h">
      <h2 id="pub-ways-h">Four ways to have a better night</h2>
      <nav className="pub-bento" aria-label="Ways to meet people">
        <Link className="pub-way pub-way--events" href="/events">
          <b>Events</b>
          <small>Concerts, parties, workshops and nights out.</small>
        </Link>
        <Link className="pub-way pub-way--dating" href="/dating/discover">
          <b>Dating</b>
          <small>Match over places you both want to go.</small>
          <span className="pub-way__stack" aria-hidden="true">
            <i />
            <i />
            <Heart size={38} fill="currentColor" />
          </span>
        </Link>
        <Link className="pub-way pub-way--groups" href="/communities">
          <b>Communities</b>
          <small>Your scene, your group chat.</small>
          <span className="pub-way__chat" aria-hidden="true">
            <i>Who&apos;s in for Friday?</i>
            <i>Me! Two tickets left</i>
            <i>See you at 9</i>
          </span>
        </Link>
        <Link className="pub-way pub-way--outings" href="/go-together">
          <b>Go together</b>
          <small>Nobody free? Join a plan or start your own.</small>
        </Link>
      </nav>
      <div className="pub-more">
        <Link href="/nightlife">Nightlife</Link>
        <Link href="/discover">Discover all</Link>
      </div>
    </section>
  );
}
