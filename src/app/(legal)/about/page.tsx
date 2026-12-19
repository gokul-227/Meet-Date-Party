import { LegalArticle } from "../legal-article";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/legal";

export const metadata = { title: "About", description: "About Meet-Date-Party: a free guide to events, nightlife and venues in cities worldwide, with ways to find people to go out with.", alternates: { canonical: "/about" }, openGraph: { title: "About", description: "About Meet-Date-Party: a free guide to events, nightlife and venues in cities worldwide, with ways to find people to go out with.", url: "/about" } };

export default function AboutPage() {
  return (
    <LegalArticle>
      <h1>About Meet-Date-Party</h1>
      <p>
        Meet-Date-Party helps adults discover what is happening around them and who to enjoy it with: events,
        nightlife, venues and communities, people to go out with, dating, and independent creators.
      </p>
      <h2>What you can do</h2>
      <ul>
        <li><Link href="/events">Find events</Link>, <Link href="/nightlife">nightlife</Link> and <Link href="/venues">venues</Link> in your city, from organizers and public open-data sources.</li>
        <li>Join <Link href="/communities">communities</Link> and plan outings with others.</li>
        <li>Meet new people through <Link href="/dating/discover">dating</Link>, with safety tools built in.</li>
        <li>Support <Link href="/creators">creators</Link> through memberships, tips and paid posts.</li>
      </ul>
      <h2>Safety first</h2>
      <p>
        Every account must belong to a person aged 18 or over. You can block and report people and content at any
        time; reports are reviewed by our moderation team. Read our <Link href="/terms">Terms of Service</Link>.
      </p>
      <h2>Contact</h2>
      <p>
        Questions, feedback, press or partnership requests: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalArticle>
  );
}
