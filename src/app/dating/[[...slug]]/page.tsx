import Link from "next/link";
import { CalendarDays, Heart, ShieldCheck, Users } from "lucide-react";
import { viewer, publicUser } from "@/lib/security";
import { redirect } from "next/navigation";
import { loginRedirect } from "@/lib/login-redirect";
import { PublicBar } from "@/components/public-bar";
import DatingEntry from "@/components/dating/entry";
export const metadata = { title: "Dating", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const PUBLIC_PREVIEW_SLUGS = new Set(["", "discover", "plans", "safety"]);

export default async function DatingPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const user = await viewer();
  const slug = (await params).slug ?? [];
  const target = "/dating" + (slug.length ? "/" + slug.map(encodeURIComponent).join("/") : "");
  if (!user) {
    const head = slug[0] ?? "";
    if (slug.length > 1 || !PUBLIC_PREVIEW_SLUGS.has(head)) {
      redirect(loginRedirect(target));
    }
    const nextQ = `?next=${encodeURIComponent(target === "/dating" ? "/dating/discover" : target)}`;
    return (
      <div className="dt-preview-shell">
        <PublicBar returnTo={target === "/dating" ? "/dating/discover" : target} />
        <main id="main-content" className="dt-preview">
          <div className="dt-preview__card">
            <span className="dt-preview__icon" aria-hidden="true">
              <Heart size={28} fill="currentColor" />
            </span>
            <h1>Date people who go to the same things</h1>
            <p className="dt-preview__lede">
              Meet-Date-Party Dating is optional, free during launch, and strictly 18+. Your dating profile stays
              separate until you choose to create one.
            </p>
            <ul className="dt-preview__points">
              <li>
                <CalendarDays size={20} aria-hidden="true" />
                <span>Connect around real local events, concerts and nightlife — not just endless swiping.</span>
              </li>
              <li>
                <ShieldCheck size={20} aria-hidden="true" />
                <span>Built-in block, report and privacy controls. Your exact location is never shared.</span>
              </li>
              <li>
                <Users size={20} aria-hidden="true" />
                <span>One passwordless account for events, communities, outings and dating.</span>
              </li>
            </ul>
            <div className="dt-preview__actions">
              <Link className="ui-btn ui-btn--primary ui-btn--lg" href={`/register${nextQ}`}>
                Join free
              </Link>
              <Link className="ui-btn ui-btn--secondary ui-btn--lg" href={`/login${nextQ}`}>
                Log in
              </Link>
            </div>
            <p className="dt-preview__note">
              You must be 18 or older to use Dating. Browse <Link href="/events">events</Link> or{" "}
              <Link href="/things-to-do">things to do</Link> without an account.
            </p>
          </div>
        </main>
      </div>
    );
  }
  return <DatingEntry socialUser={publicUser(user)} />;
}
