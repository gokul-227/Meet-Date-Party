import { pageMeta } from "@/lib/seo";
import { LegalArticle } from "../legal-article";
import { CONTACT_EMAIL, LEGAL_NOTICE_TITLE } from "@/lib/legal";

// URL stays /impressum so existing links keep working; the page is titled "Contact and legal notice" (owner decision
// 2026-12-24: it lists only the operator brand and the contact email).
export const metadata = pageMeta(
  LEGAL_NOTICE_TITLE,
  "Contact and legal notice for Meet-Date-Party: the operator, how to reach us and who is responsible for content.",
  "/impressum", undefined, "article", "/og/site",
);

export default function LegalNoticePage() {
  return (
    <LegalArticle crumb={[LEGAL_NOTICE_TITLE, "/impressum"]}>
      <h1>{LEGAL_NOTICE_TITLE}</h1>
      <p>Who runs Meet-Date-Party and how to reach us. Email is our only contact channel.</p>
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
