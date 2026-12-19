import { LegalArticle } from "../legal-article";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/legal";
import { ContactForm } from "./contact-form";

export const metadata = { title: "Contact", description: "Contact Meet-Date-Party: support, listings, data corrections, press and legal requests. We answer by email at contact@meet-date-party.com.", alternates: { canonical: "/contact" }, openGraph: { title: "Contact", description: "Contact Meet-Date-Party: support, listings, data corrections, press and legal requests. We answer by email at contact@meet-date-party.com.", url: "/contact" } };

export default function ContactPage() {
  return (
    <LegalArticle>
      <h1>Contact</h1>
      <p>
        The fastest way to reach us is email: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We usually reply
        within a few working days.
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
