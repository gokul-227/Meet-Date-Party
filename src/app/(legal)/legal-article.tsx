import { breadcrumbJsonLd, jsonLd } from "@/lib/seo";
import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import Link from "next/link";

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
      <div className="legal-layout">
      <nav className="legal-index" aria-label="On this page">
        <svg className="legal-art" viewBox="0 0 220 124" role="img" aria-labelledby="legal-art-title"><title id="legal-art-title">Colourful people connected in a community</title><path d="M34 93c22-28 40-28 62 0M125 93c20-28 39-28 61 0" fill="none" stroke="#0866ff" strokeWidth="8" strokeLinecap="round"/><circle cx="64" cy="40" r="23" fill="#31a24c"/><circle cx="156" cy="40" r="23" fill="#e4405f"/><circle cx="110" cy="63" r="17" fill="#8b5cf6"/><path d="M64 63v15m92-15v15m-46 2v10" stroke="#ff7a00" strokeWidth="8" strokeLinecap="round"/></svg>
        <h2>On this page</h2>
        {links}
        <div className="legal-related"><b>Explore Meet-Date-Party</b><Link href="/events">Events</Link><Link href="/communities">Communities</Link><Link href="/safety">Safety centre</Link><Link href="/contact">Contact support</Link></div>
      </nav>
      <details className="legal-jump">
        <summary>On this page</summary>
        {links}
      </details>
      <article>{content}</article>
      </div>
    </>
  );
}
