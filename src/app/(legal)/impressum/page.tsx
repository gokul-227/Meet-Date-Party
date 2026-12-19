import { LegalArticle } from "../legal-article";
import { CONTACT_EMAIL } from "@/lib/legal";

export const metadata = { title: "Legal notice (Impressum)", description: "Legal notice (Impressum) for Meet-Date-Party: the operator, contact address and responsible person under German law.", alternates: { canonical: "/impressum" }, openGraph: { title: "Legal notice (Impressum)", description: "Legal notice (Impressum) for Meet-Date-Party: the operator, contact address and responsible person under German law.", url: "/impressum" } };

export default function ImpressumPage() {
  return (
    <LegalArticle>
      <h1>Legal notice</h1>
      <p className="updated">Impressum</p>
      <h2>Service</h2>
      <p>Meet-Date-Party (meet-date-party.com) is an online platform for events, nightlife, communities, dating and creators.</p>
      <h2>Contact</h2>
      <p>
        Email: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
      <p>
        This address is the official contact for all legal, privacy, copyright and authority requests, including notices
        under the EU Digital Services Act (single point of contact for authorities and users).
      </p>
      <h2>Responsibility for content</h2>
      <p>
        Events, venues and other listings may come from organizers, users or public open-data sources. We check
        listings and remove unlawful content once we become aware of it. Content published by users and creators is
        the responsibility of the person who published it. Please report anything unlawful using the report button or by email.
      </p>
      <h2>External links</h2>
      <p>We are not responsible for the content of external websites linked from listings (for example ticket shops).</p>
      <h2>Online dispute resolution</h2>
      <p>
        We are neither obliged nor willing to take part in dispute resolution proceedings before a consumer arbitration board.
      </p>
    </LegalArticle>
  );
}
