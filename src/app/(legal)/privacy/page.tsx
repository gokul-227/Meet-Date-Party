import { pageMeta } from "@/lib/seo";
import { LegalArticle } from "../legal-article";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/legal";

export const metadata = pageMeta(
  "Privacy Policy",
  "How Meet-Date-Party collects, uses and protects personal data, who receives it, and how to exercise your GDPR rights.",
  "/privacy", undefined, "article", "/og/site",
);

const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

export default function PrivacyPage() {
  return (
    <LegalArticle crumb={["Privacy Policy", "/privacy"]}>
      <h1>Privacy Policy</h1>
      <p className="updated">Last updated: 25 December 2026</p>
      <p>
        This policy explains which personal data Meet-Date-Party (&quot;we&quot;) processes when you use
        meet-date-party.com, why, on which legal basis under the EU General Data Protection Regulation (GDPR), who
        helps us, and what rights you have. For all privacy questions contact us at {mail}.
      </p>

      <h2>1. Controller and contact</h2>
      <p>The controller is the operator of Meet-Date-Party, reachable at {mail}. See also <Link href="/impressum">Contact and legal notice</Link>.</p>

      <h2>2. Data we process and why</h2>
      <table>
        <thead>
          <tr><th>Data</th><th>Purpose</th><th>Legal basis (GDPR)</th></tr>
        </thead>
        <tbody>
          <tr><td>Account data: email, username, display name, one-time sign-in codes (stored only as a hash), confirmation that you are 18+</td><td>Create and secure your account, sign-in and email verification</td><td>Art. 6(1)(b) contract</td></tr>
          <tr><td>Sign-in with Google or Microsoft: the email and name of that account</td><td>Sign in without a password, only if you choose it</td><td>Art. 6(1)(b) contract</td></tr>
          <tr><td>Profile and content: photos, bio, posts, comments, messages, events, communities, RSVPs</td><td>Provide the features you use and show your content to the audience you choose</td><td>Art. 6(1)(b) contract</td></tr>
          <tr><td>Dating profile details you choose to share (for example gender, interests, preferences, which may reveal your sexual orientation)</td><td>Suggest matches and show your dating profile to other members</td><td>Art. 9(2)(a) explicit consent, which you give by filling in these fields and can withdraw by deleting them or your dating profile</td></tr>
          <tr><td>Location: the city you select and, only if you allow it in your browser, your approximate device location</td><td>Show nearby events, venues and people; your exact location is never shown to other members</td><td>Art. 6(1)(b) contract; device location only with your consent, Art. 6(1)(a)</td></tr>
          <tr><td>Invite links: your personal code and, if you joined through a member&apos;s link and kept the invite on, who invited you and when you joined</td><td>Show members who joined through their link (they see your name, username and photo). People who open your link see your first name. No rewards, no advertising, not shared with anyone else</td><td>Art. 6(1)(f) legitimate interest in letting members invite friends; you can switch it off before you join</td></tr>
          <tr><td>Payment data: purchases, subscriptions, tips and payouts (card data is handled by Stripe, we never see full card numbers)</td><td>Process payments, refunds, creator payouts, accounting</td><td>Art. 6(1)(b) contract; Art. 6(1)(c) legal obligations (tax and bookkeeping)</td></tr>
          <tr><td>Creator verification data</td><td>Confirm that creators are adults and own the rights to their content</td><td>Art. 6(1)(c) legal obligation and Art. 6(1)(f) legitimate interest in a safe platform</td></tr>
          <tr><td>Safety data: reports, blocks, moderation decisions, audit logs</td><td>Prevent abuse, fraud and illegal content, enforce our Terms</td><td>Art. 6(1)(f) legitimate interest; Art. 6(1)(c) legal obligations (for example the EU Digital Services Act)</td></tr>
          <tr><td>Technical data: IP address, device and browser information, request logs</td><td>Operate the service, security, rate limiting, error analysis</td><td>Art. 6(1)(f) legitimate interest</td></tr>
        </tbody>
      </table>
      <p>We do not sell your data and we do not use advertising or tracking cookies.</p>

      <h2>3. Cookies and local storage</h2>
      <p>
        We only use storage that is strictly necessary for the service, so no consent banner is needed. Audited
        December 2026, the complete list is:
      </p>
      <ul>
        <li><strong>fo_session</strong> (cookie, HTTP-only): keeps you signed in; deleted when you log out.</li>
        <li><strong>Sign-in security cookie</strong> (cookie, HTTP-only, about 10 minutes): protects Google and Microsoft sign-in against forgery.</li>
        <li><strong>mdp_city</strong> (cookie): remembers the city you picked so we show nearby listings.</li>
        <li><strong>Theme and 18+ listing preference</strong> (local storage on your device, never sent to us automatically).</li>
      </ul>
      <p>
        We count visits with a statistics service that sets no cookies, stores nothing on your device and does
        not build profiles or track you across sites. We do not use advertising or third-party tracking cookies.
      </p>

      <p>
        To see which steps people reach, we record product events such as &ldquo;sign-up completed&rdquo;,
        &ldquo;first RSVP&rdquo;, &ldquo;screen opened&rdquo; or &ldquo;search made&rdquo; with your account ID and a few
        fixed labels (for example the sign-in method, the kind of screen, or how many search results there were). We
        never record names, email addresses, messages, profile text, photos, what you search for, which events or
        people you look at, anything about dating, or any place more precise than a city. Signed out, a visit is
        counted once per browser tab as the kind of page and the kind of referrer (search engine, social site,
        direct), without the address, an ID or a cookie. If you arrive from a campaign link, its utm_source,
        utm_medium, utm_campaign and utm_content labels are kept in your browser tab (session storage, not a cookie)
        and attached once to your sign-up. If you enable return counts in Settings, we save your first Home visit
        week and whether you return, and count a returning visit at most once a day; turning this off clears the
        week fields. Separately, when configured, our server sends a statistics service in the EU a count event for completed event
        sign-ups with a fresh random identifier each time. Only if we switch it on, our server also sends these
        product events to that service under a one-way keyed hash of your account ID (never the ID itself), without
        cookies, session recording or location lookup. When your
        browser sends Do Not Track or Global Privacy Control, your browser sends nothing and our server forwards
        nothing about your requests to it. When you delete your account, your events are kept only as
        anonymous counts. Staff see totals only.
      </p>

      <h2>4. Who receives data</h2>
      <p>These kinds of service providers process data for us and only on our instructions:</p>
      <ul>
        <li>Hosting, database and file storage providers.</li>
        <li>Providers for network delivery, protection against attacks and cookie-less visitor statistics.</li>
        <li>Email delivery providers (account emails such as sign-in codes).</li>
        <li>Sign-in providers, including Google or Microsoft only if you choose to sign in with them.</li>
        <li>Payment providers (only if you pay for something; they are also responsible themselves for some payment data).</li>
      </ul>
      <p>You can ask for the current list of these companies, with what each one does, at {mail}.</p>
      <p>
        Event and venue listings are partly imported from public sources such as OpenStreetMap and municipal open-data
        services; map tiles may be loaded from OpenStreetMap servers, which then receive your IP address. Event images
        can be loaded directly from the organizer&apos;s or source&apos;s website. Some providers are based in the USA; where
        data leaves the EU we rely on the EU-US Data Privacy Framework or the EU Standard Contractual Clauses.
      </p>
      <p>Other members see only what you publish, in line with your visibility settings. We disclose data to authorities only where the law requires it.</p>

      <h2>5. Retention</h2>
      <ul>
        <li>
          Account and profile data: as long as your account exists. When you delete your account in Settings › Account, it is
          hidden and signed out immediately and kept for a 30-day grace period so you can change your mind (sign in again at
          /account/restore). After that we permanently delete your profile, posts, comments, RSVPs, uploaded photos and
          videos, and your dating profile, photos, likes, date of birth and other dating details, and cancel any dating
          subscription. Your user record is reduced to an anonymous &quot;Deleted user&quot; placeholder, which keeps events,
          organizer pages and communities you created available to their members. The same 30-day grace period applies
          when you delete only your dating profile; you can restore it from the dating page.
        </li>
        <li>Messages and content: kept until you or the other party delete them, or your account is deleted (when you delete your account, the text of messages you sent is erased and the other person sees &quot;Message deleted&quot;).</li>
        <li>Invite links and who joined through them: until one of the two accounts is deleted. You can replace your link at any time under Invite friends.</li>
        <li>Sign-in codes: expire after 10 minutes. Email verification links: after 24 hours.</li>
        <li>Support requests: 12 months after they are closed.</li>
        <li>Server request logs: up to 30 days, longer only to investigate a specific incident.</li>
        <li>Sign-in and security records (sign-in events and expired sign-in codes): 1 year.</li>
        <li>Notifications in the app: 6 months.</li>
        <li>Safety reports and moderation records: 2 years after the report is handled (open reports are kept until a moderator handles them). The reason for a suspension and your appeal: 2 years after the suspension ends.</li>
        <li>Staff audit log (actions taken by our team in the admin console): 3 years.</li>
        <li>Payment and invoice records (payments, payouts, tips, purchases, subscriptions): as required by tax and commercial law (up to 10 years), linked only to the anonymous placeholder after your account is deleted.</li>
      </ul>

      <h2>6. Your rights</h2>
      <p>
        You have the right to access your data, to rectification, erasure, restriction of processing, data portability
        and to object to processing based on legitimate interests (Art. 15-21 GDPR). You can withdraw consent at any time
        with effect for the future. You can download a copy of your data as a JSON file (profile, posts, comments, messages
        you sent, events, RSVPs, subscription and payment records, your dating profile and links to your media) and delete
        your account yourself in Settings › Account. Many other changes can be made directly in your settings; for
        everything else write to {mail}.
        You also have the right to lodge a complaint with a data protection supervisory authority, in particular in the EU
        member state where you live.
      </p>

      <h2>7. Age</h2>
      <p>Meet-Date-Party is only for people aged 18 or over. We delete accounts that we find belong to minors.</p>

      <h2>8. Security</h2>
      <p>Connections are encrypted (HTTPS), accounts have no password that could leak (you sign in with a one-time code or Google or Microsoft), and access to personal data is limited to what is needed to run the service.</p>

      <h2>9. Changes</h2>
      <p>We will update this policy when our service changes and tell you about important changes by email or in the app.</p>
    </LegalArticle>
  );
}
