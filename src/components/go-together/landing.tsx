// /go-together for visitors: what an outing is, and real events this week to go to. Outings themselves show only to
// members (they involve people), so nothing here names a person or counts members.
import Link from "next/link";
import { ChevronDown, Handshake, ShieldCheck, UsersRound } from "lucide-react";
import { PublicBar } from "@/components/public-bar";
import { JoinBand, PublicFooter, nextQuery } from "@/components/public/kit";
import { DatingDuoArt, FriendsOutArt, SafetyArt } from "@/components/artwork/scenes";
import { ThisWeek, load } from "@/components/onboarding/landing-live";
import { breadcrumbJsonLd, jsonLd } from "@/lib/seo";

const NEXT = "/go-together";

const POINTS = [
  [UsersRound, "", "Join an outing", "See who wants company for a concert, dinner or market in your city, and ask to come along."],
  [Handshake, "pk-ico--orange", "Start your own", "Pick an event or place, set a time and how many people can come. You approve each request."],
  [ShieldCheck, "pk-ico--green", "Plan before you meet", "Once you are in, the group has its own chat to agree where and when to meet."],
] as const;

const STEPS = [
  ["", "Find something to do", "Browse events and places in your city. You can do that without an account."],
  ["pk-ico--violet", "Start or join an outing", "Say what the plan is, or ask to join someone else's."],
  ["pk-ico--pink", "Agree in the chat", "Sort out the meeting point with the group."],
  ["pk-ico--orange", "Go together", "Meet in a public place and enjoy the event."],
] as const;

const FAQ = [
  ["Is it free?", "Yes. Joining and starting outings is free. Event tickets, if there are any, are bought from the organizer."],
  ["Is this dating?", "No. Outings are for going out with company. Dating is a separate, optional part of Meet-Date-Party."],
  ["Who sees my outing?", "You choose who can see it when you create it. Visitors without an account never see the names of the people in it."],
  ["What if someone behaves badly?", "You can block and report anyone, and our team reviews every report. Meet in public places and tell a friend where you are going."],
] as const;

export async function GoTogetherLanding() {
  const q = nextQuery(NEXT);
  const week = await load().catch(() => null);
  return (
    <div className="pk">
      <PublicBar signedIn={false} returnTo={NEXT} />
      <main id="main-content" className="pk-main">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbJsonLd([["Go together", NEXT]]) }) }} />
        <section className="pk-hero pk-hero--go">
          <div className="pk-hero__copy">
            <span className="pk-hero__kicker">Go together · Free</span>
            <h1>Find someone to go with</h1>
            <p className="pk-hero__lede">
              Want to see the concert but nobody is free? Pick an event, start an outing or ask to join one, and go
              with company.
            </p>
            <div className="pk-actions">
              <Link className="pk-btn pk-btn--white" href={`/register${q}`}>
                Join free
              </Link>
              <Link className="pk-btn pk-btn--ghost" href={`/login${q}`}>
                Log in
              </Link>
            </div>
            <p className="pk-hero__note">
              For adults 18 and over. Look around first: browse <Link href="/events">events</Link> or{" "}
              <Link href="/ideas">outing ideas</Link> without an account.
            </p>
          </div>
          <div className="pk-hero__art">
            <FriendsOutArt />
          </div>
        </section>

        <ul className="pk-cols pk-cols--3">
          {POINTS.map(([Icon, tone, title, text]) => (
            <li key={title} className="pk-card">
              <span className={`pk-ico ${tone}`} aria-hidden="true">
                <Icon size={24} />
              </span>
              <h2 className="pk-card__title">{title}</h2>
              <p>{text}</p>
            </li>
          ))}
        </ul>

        {week && week.picks.length > 0 && <ThisWeek {...week} />}

        <section className="pk-section" aria-labelledby="gt-how">
          <div className="pk-section__head">
            <h2 id="gt-how">How it works</h2>
          </div>
          <ol className="pk-cols pk-cols--4">
            {STEPS.map(([tone, title, text], i) => (
              <li key={title} className="pk-card">
                <span className={`pk-ico ${tone}`} aria-hidden="true">
                  {i + 1}
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="pk-card pk-safety" aria-labelledby="gt-safe">
          <div>
            <h2 id="gt-safe">Meet new people safely</h2>
            <p>You decide who joins your outing, and you can leave, block or report at any time.</p>
            <Link className="pk-link" href="/safety">
              Read the safety guide
            </Link>
          </div>
          <SafetyArt />
        </section>

        <section className="pk-section" aria-labelledby="gt-faq">
          <div className="pk-section__head">
            <h2 id="gt-faq">Good to know</h2>
          </div>
          <div className="pk-faq">
            {FAQ.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <ChevronDown size={20} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <JoinBand title="Do not stay home because nobody is free" next={NEXT} art={<DatingDuoArt />}>
          Join with an email code, no password needed, and find company for your next plan.
        </JoinBand>
      </main>
      <PublicFooter />
    </div>
  );
}
