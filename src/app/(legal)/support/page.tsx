import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { CONTACT_EMAIL } from "@/lib/legal";
import { LegalArticle } from "../legal-article";

export const metadata = pageMeta(
  "Support",
  "How to get help with Meet-Date-Party: the help centre, in-app reporting and email support at contact@meet-date-party.com.",
  "/support", undefined, "article", "/og/site",
);

export default function SupportPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
  return (
    <LegalArticle crumb={["Support", "/support"]}>
      <h1>Get help</h1>
      <p>
        <strong>If you are in immediate danger, call your local emergency services first</strong> (112 in Europe, 911 in
        the US and Canada).
      </p>

      <h2 id="self-help">Find an answer</h2>
      <p>
        The <Link href="/help">help centre</Link> covers your account, profile, events, communities, privacy and plans.
        Before meeting someone, read the <Link href="/safety">safety guide</Link>.
      </p>

      <h2 id="report">Report a person or content</h2>
      <p>
        Use Report on the post, comment, event, place, community, outing or message, or Safety &amp; reporting on the
        dating profile or match: it reaches our moderators directly, and you can follow it under{" "}
        <Link href="/settings">Settings</Link> › Report decisions. How reports are handled is described in the{" "}
        <Link href="/community-guidelines">community guidelines</Link>.
      </p>

      <h2 id="email">Email us</h2>
      <p>
        Email is our only support channel: {mail}. You can also use the form on the <Link href="/contact">contact page</Link>.
        We do not offer phone support.
      </p>
      <p>To help us answer quickly, please include:</p>
      <ul>
        <li>the email address of your account (never send your password or a sign-in code);</li>
        <li>a link to the profile, post, event or community concerned;</li>
        <li>what happened, and what you expected to happen.</li>
      </ul>

      <h2 id="topics">Common requests</h2>
      <ul>
        <li><strong>Account access:</strong> sign-in uses a code sent to your email, so check spam and the spelling of the address first.</li>
        <li><strong>Restore a deleted account:</strong> within 30 days, sign in at <Link href="/account/restore">/account/restore</Link>.</li>
        <li><strong>Your data:</strong> download it or delete your account yourself in <Link href="/settings">Settings</Link> › Account. Email us only for a request Settings cannot do.</li>
        <li><strong>Appeals:</strong> if your account is suspended, sign in with an email code: you see the reason and can appeal there. For anything else we decided, email us and say why you disagree.</li>
        <li><strong>Accessibility problems:</strong> see the <Link href="/accessibility">accessibility statement</Link>.</li>
        <li><strong>Security issues:</strong> report them to {mail} (also listed in our <a href="/.well-known/security.txt">security.txt</a>).</li>
      </ul>
    </LegalArticle>
  );
}
