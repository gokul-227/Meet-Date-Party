// /go-together for visitors, written for "going to a concert or event alone, find people to go with": how going
// together works, real open outings when there are any (facts only: title, time, city, free places; no names),
// the safety rules, and a first step that needs no account (browse events, open an outing). Signing up comes only
// when the visitor acts.
import { HeadArt } from "@/components/artwork/head-art";
import Link from "next/link";
import { CalendarDays, ChevronDown, Handshake, MapPin, ShieldCheck, UsersRound } from "lucide-react";
import { PublicBar } from "@/components/public-bar";
import { JoinBand, PublicFooter, nextQuery } from "@/components/public/kit";
import { ThisWeek, load } from "@/components/onboarding/landing-live";
import { openPublicOutings, outingWhen, type OpenOuting } from "@/lib/outing-preview";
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

const SAFETY = [
  "Meet for the first time at the event or in another busy public place, never at someone's home.",
  "Tell a friend where you are going, with whom, and when you expect to be back.",
  "Keep the chat on Meet-Date-Party until you feel at ease. Do not share your address or money details.",
  "Plan your own way there and back, and keep your ticket on your own phone.",
  "You can leave an outing, block or report anyone at any time. Our team reads every report.",
  "Outings are for adults 18 and over. Nobody is ever obliged to drink, stay or go on somewhere else.",
] as const;

const FAQ = [
  ["Can I go to a concert alone and still meet people?", "Yes. Open an outing for the concert, or ask to join one. You meet the group at the venue, so you never travel with strangers."],
  ["Is it free?", "Yes. Joining and starting outings is free. Event tickets, if there are any, are bought from the organizer."],
  ["Is this dating?", "No. Outings are for going out with company. Dating is a separate, optional part of Meet-Date-Party."],
  ["Who sees my outing?", "You choose who can see it when you create it. Visitors without an account never see the names of the people in it."],
  ["What if someone behaves badly?", "You can block and report anyone, and our team reviews every report. Meet in public places and tell a friend where you are going."],
] as const;

function OpenOutings({ outings }: { outings: OpenOuting[] }) {
  return (
    <section className="pk-section" aria-labelledby="gt-open">
      <div className="pk-section__head">
        <h2 id="gt-open">Open outings you can join</h2>
      </div>
      {outings.length ? (
        <ul className="pk-cols pk-cols--3">
          {outings.map((o) => (
            <li key={o.id} className="pk-card">
              <h3 className="pk-card__title">
                <Link href={`/outings/${o.id}`}>{o.title}</Link>
              </h3>
              <p>
                <CalendarDays size={16} aria-hidden="true" /> {outingWhen(o)}
              </p>
              <p>
                <MapPin size={16} aria-hidden="true" /> {o.venue ? `${o.venue.name}, ${o.city.name}` : o.city.name}
              </p>
              <p>
                <UsersRound size={16} aria-hidden="true" /> {o.places} {o.places === 1 ? "place" : "places"} free
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          No open outings are listed right now. Pick an <Link href="/events">event</Link> and start the first one: others
          going alone can ask to join.
        </p>
      )}
    </section>
  );
}

export async function GoTogetherLanding() {
  const q = nextQuery(NEXT);
  const [week, outings] = await Promise.all([load().catch(() => null), openPublicOutings().catch(() => [])]);
  return (
    <div className="pk">
      <PublicBar signedIn={false} returnTo={NEXT} />
      <main id="main-content" className="pk-main">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbJsonLd([["Go together", NEXT]]) }) }} />
        <section className="pk-hero pk-hero--go">
          <div className="pk-hero__copy">
            <span className="pk-hero__kicker">Go together · Free</span>
            <h1>Going to a concert or event alone? Find people to go with</h1>
            <p className="pk-hero__lede">
              Want to see the concert but nobody is free? Pick an event, start an outing or ask to join one, and go
              with company. You meet at the event, in public.
            </p>
            <div className="pk-actions">
              <Link className="pk-btn pk-btn--white" href="/events">
                Find an event first
              </Link>
              <Link className="pk-btn pk-btn--ghost" rel="nofollow" href={`/register${q}`}>
                Join free
              </Link>
            </div>
            <p className="pk-hero__note">
              No account needed to look around: browse <Link href="/events">events</Link>,{" "}
              <Link href="/cities">cities</Link> and open outings below. You sign up only when you start or join one.
              For adults 18 and over. Already a member? <Link href={`/login${q}`}>Log in</Link>.
            </p>
          </div>
          <HeadArt name="plans" priority />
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

        <OpenOutings outings={outings} />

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

        <section className="pk-card" aria-labelledby="gt-safe">
          <h2 id="gt-safe">Safety rules for meeting people at an event</h2>
          <p>You decide who joins your outing. These rules apply to every outing:</p>
          <ul className="gt-rules">
            {SAFETY.map((rule) => (
              <li key={rule}>
                <ShieldCheck size={18} aria-hidden="true" /> {rule}
              </li>
            ))}
          </ul>
          <Link className="pk-link" href="/safety">
            Read the full safety guide
          </Link>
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

        <JoinBand title="Do not stay home because nobody is free" next={NEXT}>
          Join with an email code, no password needed, and find company for your next plan.
        </JoinBand>
      </main>
      <PublicFooter />
    </div>
  );
}
