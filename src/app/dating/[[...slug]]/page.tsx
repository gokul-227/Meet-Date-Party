import { HeadArt } from "@/components/artwork/head-art";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Check, ChevronDown, ShieldCheck, Users } from "lucide-react";
import { breadcrumbJsonLd, jsonLd, NOINDEX, pageMeta } from "@/lib/seo";
import { viewer, publicUser } from "@/lib/security";
import { redirect } from "next/navigation";
import { loginRedirect } from "@/lib/login-redirect";
import { PublicBar } from "@/components/public-bar";
import DatingEntry from "@/components/dating/entry";
import { INTENTION_LABELS, PROMPT_TEXT } from "@/components/dating/options";
import { JoinBand, PublicFooter, nextQuery } from "@/components/public/kit";
// Only the dating app uses these styles, so other pages do not wait for them before first paint (perf item 5).
import "@/app/dating.css";
import "@/app/dating-profile-setup.css";
import "@/app/dating-discover-likes.css";
import "@/app/dating-chat.css";
import "@/app/dating-moment.css";
/** The landing page at /dating is public; every other dating address is private or a copy of it. */
export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const landing = !(await params).slug?.length && !(await viewer());
  if (!landing) return { title: "Dating", ...NOINDEX };
  return pageMeta(
    "Dating for people who like going out",
    "Meet someone who goes to the same concerts, dinners and events. Optional, free during launch, strictly 18+ and separate from your main profile.",
    "/dating", undefined, "website", "/og/dating",
  );
}
export const dynamic = "force-dynamic";

const PUBLIC_PREVIEW_SLUGS = new Set(["", "discover", "plans", "safety"]);

const POINTS = [
  [CalendarDays, "", "Start from a real plan", "Connect around real local events, concerts and nightlife — not just endless swiping."],
  [ShieldCheck, "pk-ico--green", "Stay in control", "Built-in block, report and privacy controls. Your exact location is never shared."],
  [Users, "pk-ico--violet", "One account", "One passwordless account for events, communities, outings and dating."],
] as const;

const STEPS = [
  ["", "Create your profile", "Add photos, answer a few prompts and say what you are looking for."],
  ["pk-ico--violet", "Set your filters", "Choose age, distance and who you want to meet. You only see people whose choices fit yours, too."],
  ["pk-ico--pink", "Like and match", "When you both like each other it is a match, and you can start a chat."],
  ["pk-ico--orange", "Go somewhere", "Pick something from the event listings and meet in a public place."],
] as const;

const FAQ = [
  ["Does dating cost anything?", "No. Every plan is free during launch and we do not ask for card details. We will tell you before any charge."],
  ["Do I have to use dating?", "No. Dating is optional. You can use events, communities and outings without ever creating a dating profile."],
  ["What do other people see about my location?", "Only an approximate distance, never your coordinates. You can also hide your distance completely."],
  ["Who can join?", "Dating is strictly for adults aged 18 or older. Report anyone who seems younger and our team will look into it."],
] as const;

function DatingPreview({ next }: { next: string }) {
  const q = nextQuery(next);
  return (
    <div className="pk">
      <PublicBar active="dating" returnTo={next} />
      <main id="main-content" className="pk-main">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbJsonLd([["Dating", "/dating"]]) }) }} />
        <section className="pk-hero pk-hero--vivid">
          <div className="pk-hero__copy">
            <span className="pk-hero__kicker">Dating · 18+ · Free during launch</span>
            <h1>Date people who go to the same things</h1>
            <p className="pk-hero__lede">
              Meet-Date-Party Dating is optional, free during launch, and strictly 18+. Your dating profile stays
              separate until you choose to create one.
            </p>
            <div className="pk-actions">
              <Link className="pk-btn pk-btn--white" rel="nofollow" href={`/register${q}`}>
                Join free
              </Link>
              <Link className="pk-btn pk-btn--ghost" href={`/login${q}`}>
                Log in
              </Link>
            </div>
            <p className="pk-hero__note">
              You must be 18 or older to use Dating. Browse <Link href="/events">events</Link> or{" "}
              <Link href="/things-to-do">things to do</Link> without an account.
            </p>
          </div>
          <HeadArt name="dating" priority />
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

        <section className="pk-section" aria-labelledby="dt-how">
          <div className="pk-section__head">
            <h2 id="dt-how">How dating works here</h2>
            <Link href="/pricing">Compare plans</Link>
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

        <div className="pk-cols pk-cols--2">
          <section className="pk-card" aria-labelledby="dt-intent">
            <h2 id="dt-intent">Say what you are looking for</h2>
            <p>Pick an intention for your profile, so nobody has to guess.</p>
            <ul className="pk-chips pk-chips--brand">
              {Object.values(INTENTION_LABELS).map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
            <h3>Prompts that start a conversation</h3>
            <ul className="pk-chips">
              {Object.values(PROMPT_TEXT).slice(0, 8).map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          </section>
          <section className="pk-card pk-safety" aria-labelledby="dt-safe">
            <div>
              <h2 id="dt-safe">Safety comes first</h2>
              <ul className="pk-checks">
                {[
                  ["Block and report", "Available for every person you see or chat with."],
                  ["Approximate distance only", "You can hide it, and turn location off at any time."],
                  ["Photo verification", "Ask our team to check your photo and show a check mark."],
                ].map(([title, text]) => (
                  <li key={title}>
                    <Check size={20} aria-hidden="true" />
                    <span>
                      <b>{title}</b>
                      {text}
                    </span>
                  </li>
                ))}
              </ul>
              <Link className="pk-link" href="/safety">
                Read the safety guide
              </Link>
            </div>
          </section>
        </div>

        <section className="pk-section" aria-labelledby="dt-faq">
          <div className="pk-section__head">
            <h2 id="dt-faq">Good to know</h2>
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

        <JoinBand title="Your next date could start with a plan" next={next}>
          Join with an email code, no password needed. Look around first and create a dating profile only if you want one.
        </JoinBand>
      </main>
      <PublicFooter />
    </div>
  );
}

export default async function DatingPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const user = await viewer();
  const slug = (await params).slug ?? [];
  const target = "/dating" + (slug.length ? "/" + slug.map(encodeURIComponent).join("/") : "");
  if (!user) {
    const head = slug[0] ?? "";
    if (slug.length > 1 || !PUBLIC_PREVIEW_SLUGS.has(head)) {
      redirect(loginRedirect(target));
    }
    return <DatingPreview next={target === "/dating" ? "/dating/discover" : target} />;
  }
  return <DatingEntry socialUser={publicUser(user)} />;
}
