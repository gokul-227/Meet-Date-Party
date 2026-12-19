import { breadcrumbJsonLd, jsonLd } from "@/lib/seo";
import Link from "next/link";
import { BookOpen, CalendarDays, HeartHandshake, ShieldCheck } from "lucide-react";
import { LEGAL_LINKS } from "@/lib/legal";
import { Children, cloneElement, isValidElement, type ReactNode } from "react";

// Derive navigation from the actual headings so translations and deep links stay in sync.
export function LegalArticle({ children, crumb }: { children: ReactNode; crumb?: [string, string] }) {
  const links: ReactNode[] = [];
  const content = Children.map(children, (child) => {
    if (
      !isValidElement<{ id?: string; children?: ReactNode }>(child) ||
      child.type !== "h2"
    )
      return child;
    const id = child.props.id ?? "section-" + (links.length + 1);
    links.push(
      <a key={id} href={"#" + id}>
        {child.props.children}
      </a>,
    );
    return cloneElement(child, { id });
  });

  return (
    <>
      {crumb && <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbJsonLd([crumb]) }),
      }} />}
      <div className="legal-article-grid">
      <aside className="legal-context" aria-label="Helpful information">
        <section className="legal-context-card legal-context-card--blue"><span className="legal-context-icon"><ShieldCheck size={21}/></span><h2>Your rights and safety</h2><p>Clear guidance for using the service and getting help.</p><Link href="/safety">Visit the safety centre</Link></section>
        <section className="legal-context-card"><h2>Company information</h2><nav aria-label="Legal pages">{LEGAL_LINKS.filter((item)=>item.href!=="/contact").map((item)=><Link key={item.href} href={item.href}><BookOpen size={16}/>{item.label}</Link>)}</nav></section>
      </aside>
      <div className="legal-article-main">
      <nav className="legal-index" aria-label="On this page">
        <h2>On this page</h2>
        {links}
      </nav>
      <details className="legal-jump">
        <summary>On this page</summary>
        {links}
      </details>
      <article>{content}</article>
      </div>
      <aside className="legal-context legal-context--right"><section className="legal-context-card legal-context-card--violet"><span className="legal-context-icon"><HeartHandshake size={21}/></span><h2>Made for meeting well</h2><p>Find plans, venues and people while keeping control of your experience.</p><Link href="/events"><CalendarDays size={16}/> Browse events</Link></section><section className="legal-context-card"><h2>Need help?</h2><p>Our contact form is ready for support, privacy and listing questions.</p><Link href="/contact">Contact the team</Link></section></aside>
      </div>
    </>
  );
}
