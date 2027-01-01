import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { CONTACT_EMAIL } from "@/lib/legal";
import { LegalArticle } from "../legal-article";

export const metadata = pageMeta(
  "Community guidelines",
  "What is and isn't allowed on Meet-Date-Party: 18+ only, consent, no harassment, scams or explicit content in public areas, and how reporting and moderation work.",
  "/community-guidelines", undefined, "article", "/og/site",
);

export default function CommunityGuidelinesPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
  return (
    <LegalArticle crumb={["Community guidelines", "/community-guidelines"]}>
      <h1>Community guidelines</h1>
      <p>
        Meet-Date-Party is for meeting people at events, in communities, on outings and, if you choose, through dating.
        These guidelines summarise the rules in our <Link href="/terms">Terms of Service</Link>; where they differ, the
        Terms apply.
      </p>

      <h2 id="adults">Adults only</h2>
      <ul>
        <li>Every account must belong to one real person aged 18 or over. We may ask you to confirm your age.</li>
        <li>Anything that sexualises a person under 18 is never allowed. We remove it and report it to the authorities.</li>
      </ul>

      <h2 id="respect">Be respectful</h2>
      <ul>
        <li>No harassment, threats, bullying, stalking or hate. Do not attack people for who they are.</li>
        <li>No means no. If someone doesn&apos;t reply, declines or blocks you, leave it there.</li>
        <li>Don&apos;t share other people&apos;s private details, photos or conversations without their permission.</li>
      </ul>

      <h2 id="consent">Consent</h2>
      <ul>
        <li>Only post photos and videos of people who agreed to it.</li>
        <li>Everyone shown in content must be an adult who agreed to it being made and published.</li>
        <li>Meeting someone in person never obliges you to anything. Either of you can leave at any time.</li>
      </ul>

      <h2 id="honest">Be honest</h2>
      <ul>
        <li>No fake profiles, impersonation or fake events and listings.</li>
        <li>No scams: never ask for money, gift cards or crypto, and don&apos;t solicit money under false pretences.</li>
        <li>No spam, and no offering or requesting sexual services for payment.</li>
      </ul>

      <h2 id="explicit">No explicit content in public areas</h2>
      <p>
        Sexually explicit content is not allowed in public areas: event and venue listings, communities, profiles,
        outings and search. Posts marked 18+ stay hidden until a signed-in adult chooses to see them, never appear in
        public listings or search results, and can never be sold, put behind a paid tier or used to receive tips.
      </p>

      <h2 id="report">Blocking and reporting</h2>
      <ul>
        <li>
          <strong>Block</strong> anyone you don&apos;t want to hear from. They are not told, and you stop seeing each other.
          Manage blocks in <Link href="/settings">Settings</Link> › Privacy &amp; safety.
        </li>
        <li>
          <strong>Report</strong> posts from the post menu (⋯) and dating profiles or matches from Safety &amp; reporting.
          For events, venues, communities and messages, email {mail} with a link.
        </li>
      </ul>
      <p>The <Link href="/safety">safety guide</Link> shows each step.</p>

      <h2 id="moderation">How moderation works</h2>
      <ul>
        <li>Reports go to a queue that only our moderators see. The person you report is not told who reported them.</li>
        <li>A moderator reviews each report and either removes the content, suspends the account that posted it, closes the report without action, or dismisses it.</li>
        <li>You get a notification once your report has been reviewed, saying whether action was taken.</li>
        <li>Every moderation decision is recorded in an internal audit log.</li>
      </ul>

      <h2 id="violations">What happens when rules are broken</h2>
      <p>
        Depending on how serious it is, we remove the content, restrict features or suspend or close the account.
        Content that is illegal or puts someone at risk is removed, and where the law requires it we report it to the
        authorities. Where reasonable we tell you why and give you the chance to respond.
      </p>
      <p>If your account is suspended, sign in with an email code to see the reason and send an appeal. A person reads every appeal.</p>
      <p>If you think we got something else wrong, email {mail} and explain why. You can contest any moderation decision this way.</p>
    </LegalArticle>
  );
}
