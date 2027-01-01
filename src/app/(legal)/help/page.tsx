import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { CONTACT_EMAIL } from "@/lib/legal";
import { LegalArticle } from "../legal-article";

export const metadata = pageMeta(
  "Help centre",
  "Answers about your Meet-Date-Party account, profile, safety, events, communities, privacy and plans (free during launch).",
  "/help", undefined, "article", "/og/site",
);

// Every answer describes how the product works today; update it together with the feature it explains.
export default function HelpPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
  return (
    <LegalArticle crumb={["Help centre", "/help"]}>
      <h1>Help centre</h1>
      <p>
        Short answers about how Meet-Date-Party works today. Can&apos;t find what you need? See{" "}
        <Link href="/support">how to get help</Link> or email {mail}.
      </p>
      <p>
        New here? <Link href="/everything">Explore everything</Link> lists every feature with a short note on what it does.
      </p>

      <h2 id="account">Account and sign-in</h2>
      <h3>How do I create an account?</h3>
      <p>
        Choose <Link rel="nofollow" href="/register">Join</Link>, enter your email address and confirm it with the code we send you. You
        can also continue with Google or Microsoft. You must be 18 or older, and you confirm that and accept the{" "}
        <Link href="/terms">Terms</Link> before your account is ready.
      </p>
      <h3>I didn&apos;t get the sign-in code</h3>
      <p>
        Check your spam folder and that the address is spelled correctly. On the code screen you can ask for a new code
        after a short wait, or go back and change the address.
      </p>
      <h3>How long do I stay signed in?</h3>
      <p>Up to 7 days on each browser, or until you sign out from the account menu.</p>
      <h3>How do I delete my account?</h3>
      <p>
        Go to <Link href="/settings">Settings</Link> › Account and choose Delete account. Your account is hidden and signed
        out at once. For 30 days you can change your mind by signing in at{" "}
        <Link href="/account/restore">/account/restore</Link>; after that your data is erased for good. Download a copy of
        your data on the same page first if you want one.
      </p>

      <h2 id="profile">Your profile</h2>
      <h3>How do I edit my profile?</h3>
      <p>
        Open <Link href="/settings">Settings</Link> › Profile to change your name, photo, bio and home city, then choose Save
        changes. Your username is your public address on the site.
      </p>
      <h3>Who can see my profile?</h3>
      <p>
        By default other members can see it. Turn on <em>Private profile</em> in Settings › Privacy &amp; safety so only
        people you approve can see it.
      </p>
      <h3>Is dating part of my profile?</h3>
      <p>
        No. Dating is optional and has its own profile. You only appear in dating after you set it up under{" "}
        <Link href="/dating">Dating</Link>, and your exact location is never shown there: other people see only an
        approximate distance.
      </p>

      <h2 id="safety">Safety</h2>
      <h3>How do I block someone?</h3>
      <p>
        In dating, open the profile or match and choose Safety &amp; reporting › Block. You can review and undo blocks in
        Settings › Privacy &amp; safety › Blocked people. The other person is not told.
      </p>
      <h3>How do I report something?</h3>
      <p>
        Use Report in the post menu (⋯), or Safety &amp; reporting on a dating profile or match. For an event, venue,
        community or message, email {mail} with a link to it. Moderators review every report; the person you report is
        not told who reported them.
      </p>
      <p>
        Read the <Link href="/safety">safety guide</Link> before meeting someone in person, and the{" "}
        <Link href="/community-guidelines">community guidelines</Link> for what is and isn&apos;t allowed.
      </p>

      <h2 id="events">Events</h2>
      <h3>How do I find events?</h3>
      <p>
        Open <Link href="/events">Events</Link> and pick your city, or browse <Link href="/things-to-do">things to do</Link>.
        Some listings come from organizers and members, others from public open-data sources, so check the details with
        the organizer before you go.
      </p>
      <h3>What do Going, Interested and Save do?</h3>
      <p>
        <em>Going</em> adds you to the guest list (some events ask the organizer to approve you, or put you on a waitlist
        when full). <em>Interested</em> keeps it on your radar. <em>Save</em> adds it to your <Link href="/saved">Saved</Link>{" "}
        list. You can also add an event to your own calendar.
      </p>
      <h3>Can I create an event?</h3>
      <p>
        Yes, signed-in members can choose <Link href="/events/new">Create event</Link>. For many events, <Link href="/events/import">connect your calendar or upload a file</Link>. To go with others instead, start an
        outing in <Link href="/go-together">Go Together</Link>.
      </p>

      <h2 id="communities">Communities</h2>
      <h3>How do I join a community?</h3>
      <p>
        Open a community from <Link href="/communities">Communities</Link> and choose Join. Private communities show{" "}
        <em>Request to join</em> instead, and you see the discussion once you are accepted. You can leave at any time.
      </p>
      <h3>Can I start my own?</h3>
      <p>
        Yes: choose <Link href="/communities/new">Create community</Link>. As its creator you are responsible for keeping
        it within the community guidelines.
      </p>

      <h2 id="privacy">Privacy</h2>
      <h3>Who can message me?</h3>
      <p>Turn off <em>Allow direct messages</em> in Settings › Privacy &amp; safety to stop new conversations. Existing chats stay.</p>
      <h3>What data do you keep and how do I get a copy?</h3>
      <p>
        The <Link href="/privacy">Privacy Policy</Link> explains what we store and why. Download your data from Settings ›
        Account. We use only the cookies and browser storage the site needs to work; the full list is on{" "}
        <Link href="/cookies">Cookies and storage</Link>.
      </p>

      <h2 id="billing">Plans and billing</h2>
      <p>
        Every plan is free during launch and we do not take payments. You can see the plans on{" "}
        <Link href="/pricing">Pricing</Link>. Prices are in euros, and we will tell you before anything starts to cost money.
      </p>
    </LegalArticle>
  );
}
