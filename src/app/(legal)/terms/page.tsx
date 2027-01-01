import { pageMeta } from "@/lib/seo";
import { LegalArticle } from "../legal-article";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/legal";

export const metadata = pageMeta(
  "Terms of Service",
  "The terms for using Meet-Date-Party: accounts, listings, community rules, paid features, liability and how disputes are handled.",
  "/terms", undefined, "article", "/og/site",
);

const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

export default function TermsPage() {
  return (
    <LegalArticle crumb={["Terms of Service", "/terms"]}>
      <h1>Terms of Service</h1>
      <p className="updated">Last updated: 1 January 2027</p>
      <p>
        These terms apply to your use of Meet-Date-Party (meet-date-party.com). By creating an account you accept them.
        Questions: {mail}.
      </p>

      <h2>1. Adults only</h2>
      <p>
        You must be at least 18 years old to create an account or use any member feature. You may hold only one personal
        account, and the information you give must be true. We may ask you to confirm your age and close accounts that do
        not meet this requirement.
      </p>

      <h2>2. Your account</h2>
      <p>
        We never ask for a password: you sign in with a one-time code sent to your email, or with Google or Microsoft.
        Never share a sign-in code with anyone, including people who say they work for us, and keep your email account
        secure. Tell us at {mail} if you think your account was misused. You are responsible for activity on your account.
      </p>

      <h2>3. Community rules</h2>
      <p>You must not:</p>
      <ul>
        <li>harass, threaten, bully, stalk or discriminate against anyone, or promote hate or violence;</li>
        <li>post content that is illegal, sexualizes minors in any way, or shows anyone without their consent;</li>
        <li>impersonate others, create fake profiles or listings, scam, spam or solicit money under false pretenses;</li>
        <li>offer or request sexual services for payment, or advertise illegal goods or services;</li>
        <li>infringe copyright, trademarks or other rights, or share other people&apos;s private data;</li>
        <li>scrape the service, bypass security measures or interfere with its operation.</li>
      </ul>
      <p>Report violations with the report button or by email. We review reports and may remove content or restrict accounts.</p>

      <h2>4. Dating and meeting people safely</h2>
      <p>
        We do not run criminal background checks and cannot guarantee anyone&apos;s identity or intentions. Meet in public
        places, tell a friend where you are, arrange your own transport, never send money to people you have not met, and
        leave if you feel unsafe. You are responsible for your
        interactions with other members, online and offline.
      </p>

      <h2>5. Events and listings</h2>
      <p>
        Events and venues may come from organizers, members or public open-data sources. Details can change or be wrong;
        check with the organizer before you go. Tickets bought from external providers are subject to their terms.
        Organizers are responsible for their events and must follow applicable law.
      </p>

      <h2>6. Creators</h2>
      <ul>
        <li>Creators must complete our verification before publishing or earning, and must be 18 or over.</li>
        <li>You may publish only content you own or have the rights to, and every person shown must be an adult who has consented to its creation and publication.</li>
        <li>Content marked as 18+ (explicit) is not available at this time, and explicit content can never be sold, put behind a paid tier, or used to receive tips.</li>
        <li>You keep ownership of your content and give us a non-exclusive licence to host, display and distribute it on the platform for as long as it is online.</li>
        <li>Creators are responsible for the taxes on their earnings.</li>
      </ul>

      <h2>7. Payments, subscriptions and refunds</h2>
      <p>
        Payments are processed by Stripe. Prices are shown before you pay and include applicable taxes where required.
        Subscriptions renew automatically at the end of each period until you cancel; you can cancel at any time in your
        settings and keep access until the end of the paid period. Because digital content and services are provided
        immediately, you agree that your right of withdrawal ends once delivery starts, where the law allows this. If you
        were charged in error, or a purchase was not delivered, contact {mail} and we will refund you. Your statutory rights
        remain unaffected. Chargebacks for valid purchases may lead to account suspension.
      </p>

      <h2>8. Termination</h2>
      <p>
        You can delete your account at any time in Settings › Account or by writing to {mail}. Your account is hidden and
        signed out at once; you can cancel within 30 days by signing in again at /account/restore, after which your data is
        permanently deleted as described in the privacy policy. We may suspend or close accounts
        and remove content that breaks these terms or the law, or that puts others at risk. Where reasonable we will tell you
        why and give you the chance to respond. You can contest moderation decisions by email.
      </p>

      <h2>9. Liability</h2>
      <p>
        We provide the service with care but cannot guarantee that it is always available or free of errors. We are liable
        without limitation for intent, gross negligence and injury to life, body or health, and under mandatory product
        liability law. For slight negligence we are liable only for breach of essential obligations and limited to the
        typical, foreseeable damage. We are not liable for content or conduct of other members or third parties.
      </p>

      <h2>10. Changes and law</h2>
      <p>
        We may update these terms; we will notify you of material changes in advance, and you may delete your account if
        you do not agree. The law of the Federal Republic of Germany applies, without depriving consumers of the mandatory
        protection of the law of their country of residence. See also our <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </LegalArticle>
  );
}
