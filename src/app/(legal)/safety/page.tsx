import { LegalArticle } from "../legal-article";
// /safety: public, server-rendered safety guide (owner decision, wave 4). Email is the only contact channel.
import Link from "next/link";
import type { Metadata } from "next";
import { CONTACT_EMAIL } from "@/lib/legal";
import { absUrl, breadcrumbJsonLd, jsonLd, SITE_NAME } from "@/lib/seo";

const title = "Safety: meeting people, blocking and reporting";
const description =
  "How to stay safe on Meet-Date-Party: tips for meeting someone in person, how to block and report people and content, and our 18+ rules.";
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/safety" },
  openGraph: { title, description, url: "/safety", type: "article", siteName: SITE_NAME, images: [{ url: "/og/site", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og/site"] },
};

const ld = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebPage", "@id": absUrl("/safety") + "#webpage", url: absUrl("/safety"), name: title, description, inLanguage: "en" },
    breadcrumbJsonLd([["Safety", "/safety"]]),
  ],
};

export default function SafetyPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
  return (
    <LegalArticle art="safety">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <h1>Safety on Meet-Date-Party</h1>
      <p>
        Meet-Date-Party is for going out and meeting people: events, outings, communities and dating. Most people you
        meet here are exactly who they say they are. These tips help you keep it that way, and explain what to do when
        something feels wrong.
      </p>
      <p>
        <strong>If you are in immediate danger, call your local emergency services first</strong> (112 in Europe, 911
        in the US and Canada).
      </p>

      <h2 id="tips">Safety tips</h2>
      <ul>
        <li>Take your time. Chat on Meet-Date-Party before you move to another app or share your number.</li>
        <li>Keep personal details private: your home address, workplace, daily routine and financial information.</li>
        <li>Never send money, gift cards or crypto to someone you have not met, whatever the story.</li>
        <li>Be wary of anyone who pushes to move fast, avoids video calls or asks you to keep things secret.</li>
        <li>Check that photos and details add up. A profile you cannot verify is a reason to slow down.</li>
        <li>Trust your instincts. You never owe anyone a meeting, a reply or an explanation.</li>
      </ul>

      <h2 id="meeting">Meeting in person</h2>
      <ul>
        <li>Meet in a busy public place: an event, a bar or a café. Not at your home or theirs.</li>
        <li>Tell a friend where you are going, who you are meeting and when you expect to be back.</li>
        <li>Arrange your own way there and back, and keep your phone charged.</li>
        <li>Keep an eye on your drink and stay in control of how much you drink.</li>
        <li>Going to an event? Go-together groups and outings let you meet in a group first.</li>
        <li>Leave whenever you want to. If you feel unsafe, ask venue staff for help.</li>
      </ul>

      <h2 id="block">How to block someone</h2>
      <p>Blocking is private: the other person is not told. Once blocked, you no longer see each other.</p>
      <ul>
        <li>
          <strong>Dating:</strong> open the profile or match and choose <em>Safety &amp; reporting</em> › Block, or use
          the <Link href="/dating/safety">dating safety centre</Link>.
        </li>
        <li>
          <strong>Go Together, chats and outings:</strong> add the username under <em>Blocked people</em> in your Go
          Together profile.
        </li>
        <li>
          You can review and undo blocks at any time in <Link href="/settings">Settings</Link> › Privacy &amp; safety ›
          Blocked people.
        </li>
      </ul>

      <h2 id="report">How to report</h2>
      <ul>
        <li>
          <strong>Posts:</strong> open the post menu (⋯) and choose <em>Report</em>. Tell us what is wrong in a sentence
          or two.
        </li>
        <li>
          <strong>Dating profiles and matches:</strong> choose <em>Safety &amp; reporting</em>, pick a category and
          describe what happened.
        </li>
        <li>
          <strong>Anything else</strong> (an event, a venue, a community or a message): email {mail} with a link to it.
        </li>
      </ul>
      <p>
        Only our moderators see reports, and the person you report is not told who reported them. We review every
        report and may remove content, restrict features or close accounts. For a report about a crime, please also
        contact the police.
      </p>

      <h2 id="adults">18+ rules</h2>
      <ul>
        <li>Every account must belong to a person aged 18 or over. We may ask you to confirm your age.</li>
        <li>Content that shows or involves anyone under 18 in a sexual way is never allowed. We remove it and report it to the authorities.</li>
        <li>Posts marked 18+ stay hidden until a signed-in adult chooses to see them, and are never shown in public listings or search results.</li>
        <li>18+ posts can never be sold, put behind a paid tier or used to receive tips.</li>
        <li>Everyone shown in content must be an adult who agreed to it being made and published.</li>
      </ul>
      <p>
        The full rules are in our <Link href="/terms">Terms of Service</Link>. How we handle your data is in the{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2 id="contact">Contact</h2>
      <p>
        For safety concerns, appeals and anything the report buttons do not cover, email {mail}. Please include a link
        to the profile, post or event, and never send your password.
      </p>
    </LegalArticle>
  );
}
