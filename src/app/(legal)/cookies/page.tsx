import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { CONTACT_EMAIL } from "@/lib/legal";
import { COOKIES, LOCAL_STORAGE, SESSION_STORAGE, type StorageRow as Row } from "@/lib/cookie-inventory";
import { LegalArticle } from "../legal-article";

export const metadata = pageMeta(
  "Cookies and storage",
  "The complete list of cookies and browser storage Meet-Date-Party sets, with purpose and lifetime. No advertising or tracking cookies.",
  "/cookies", undefined, "article", "/og/site",
);

function Table({ caption, rows }: { caption: string; rows: Row[] }) {
  return (
    <div className="legal-table">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Purpose</th>
            <th scope="col">Lifetime</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, purpose, lifetime]) => (
            <tr key={name}>
              <th scope="row">
                <code>{name}</code>
              </th>
              <td data-label="Purpose">{purpose}</td>
              <td data-label="Lifetime">{lifetime}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CookiesPage() {
  return (
    <LegalArticle crumb={["Cookies and storage", "/cookies"]}>
      <h1>Cookies and storage</h1>
      <p className="updated">Last checked against the code: December 2026</p>
      <p>
        Meet-Date-Party uses only cookies and browser storage that the site needs to work or that remember a choice you
        made. We do not use advertising, tracking or third-party cookies, so there is no consent banner.
      </p>

      <h2 id="cookies">Cookies</h2>
      <p>All our cookies are first-party, sent only to meet-date-party.com, and marked SameSite=Lax.</p>
      <Table caption="Cookies set by meet-date-party.com" rows={COOKIES} />

      <h2 id="local-storage">Local storage</h2>
      <p>Kept on your device and never sent to us automatically.</p>
      <Table caption="Local storage keys" rows={LOCAL_STORAGE} />

      <h2 id="session-storage">Session storage</h2>
      <p>Kept only for the current browser tab and deleted when you close it.</p>
      <Table caption="Session storage keys" rows={SESSION_STORAGE} />

      <h2 id="analytics">Visitor statistics and error reports</h2>
      <p>
        We count visits with Cloudflare Web Analytics, which sets no cookies and stores nothing on your device. Our own
        product statistics use no cookies either: only the two session storage entries above, and nothing at all when
        your browser sends Do Not Track or Global Privacy Control. When a
        page crashes, an error report without cookies, passwords or email addresses is sent to us so we can fix it; this
        also stores nothing on your device.
      </p>

      <h2 id="control">Your choices</h2>
      <p>
        You can delete cookies and site data in your browser settings at any time. If you delete <code>fo_session</code>{" "}
        you are signed out; deleting the others only resets the choices listed above. More about how we handle data is in
        the <Link href="/privacy">Privacy Policy</Link>. Questions: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalArticle>
  );
}
