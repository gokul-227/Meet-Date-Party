import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { CONTACT_EMAIL } from "@/lib/legal";
import { LegalArticle } from "../legal-article";

export const metadata = pageMeta(
  "Accessibility statement",
  "Meet-Date-Party aims to meet WCAG 2.2 level AA. What we test, the gaps we know about and how to report a problem.",
  "/accessibility", undefined, "article", "/og/site",
);

export default function AccessibilityPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
  return (
    <LegalArticle crumb={["Accessibility", "/accessibility"]}>
      <h1>Accessibility statement</h1>
      <p className="updated">Last reviewed: December 2026</p>
      <p>
        We want everyone to be able to find events, join communities and meet people on Meet-Date-Party. Our target is
        the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. We are not there everywhere yet, and this page
        says where we fall short.
      </p>

      <h2 id="what-we-do">What we do</h2>
      <ul>
        <li>Pages have one main heading, landmarks and a skip link, and every control can be reached with the keyboard with a visible focus ring.</li>
        <li>Text and controls are designed for at least 4.5:1 contrast in both light and dark mode, and dark mode follows your device setting.</li>
        <li>Layouts work from 360 pixels wide upwards without sideways scrolling, and buttons on touch screens are at least 44 pixels tall.</li>
        <li>Animation is kept to menus and loading placeholders, and is switched off when your device asks for reduced motion.</li>
        <li>We check our pages with the axe accessibility engine (WCAG 2.0, 2.1 and 2.2 A and AA rules) and fix what it finds.</li>
      </ul>

      <h2 id="known-gaps">Known gaps</h2>
      <ul>
        <li>Our automated checks run in Chrome. We have not yet completed full manual testing with screen readers, or in Firefox and Safari.</li>
        <li>Event and venue maps are pictures made of map tiles and can&apos;t be explored with a screen reader. The address is always given as text next to the map.</li>
        <li>Photos uploaded by members, organizers and creators have no written descriptions yet, so screen readers skip them.</li>
        <li>Events and venues without a photo show a drawn cover. It is labelled as an illustration and carries no information of its own.</li>
      </ul>

      <h2 id="report">Report a problem</h2>
      <p>
        If something on the site doesn&apos;t work for you with your setup, email {mail}. Tell us the page address, what you
        were trying to do and which browser and assistive technology you use. We read every message and treat these
        problems as bugs.
      </p>
      <p>
        You can also reach us through the <Link href="/contact">contact form</Link>, or see <Link href="/support">how to get help</Link>.
      </p>
    </LegalArticle>
  );
}
