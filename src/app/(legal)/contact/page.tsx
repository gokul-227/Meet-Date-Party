import { pageMeta } from "@/lib/seo";
import { LegalArticle } from "../legal-article";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/legal";
import { ContactForm } from "./contact-form";

export const metadata = pageMeta(
  "Contact and support",
  "Contact Meet-Date-Party: support, listings, data corrections, press and legal requests. We answer by email at contact@meet-date-party.com.",
  "/contact", undefined, "article", "/og/site",
);

export default function ContactPage() {
  return (
    <LegalArticle crumb={["Contact", "/contact"]}>
      <h1>Contact</h1>
      <p>
        The fastest way to reach us is email: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We usually reply
        within a few working days.
      </p>
      <h2>List your events</h2>
      <p>
        You do not need to write to us for this. <Link href="/events/new">Publish an event</Link> yourself, or{" "}
        <Link href="/events/import">add many events at once</Link>: connect your calendar and it stays up to date, or
        upload a file. It is free.
      </p>
      <h2>Send us a message</h2>
      <ContactForm />
      <h2>Please include</h2>
      <ul>
        <li>Account and privacy requests: the email address of your account (never send your password).</li>
        <li>Reports about content or a person: a link to the profile, post or event. You can also use the report button on the content itself, which is faster.</li>
        <li>Copyright or legal notices: what is affected, where it appears, and your contact details.</li>
      </ul>
      <p>
        In an emergency, contact your local emergency services first. See also our <Link href="/privacy">Privacy Policy</Link>{" "}
        and <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalArticle>
  );
}
