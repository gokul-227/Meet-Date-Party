import { breadcrumbJsonLd, jsonLd } from "@/lib/seo";
import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import Link from "next/link";
import { HeadArt, type HeadArtName } from "@/components/artwork/head-art";

const ART: Record<string, HeadArtName> = {
  "/safety": "safety", "/community-guidelines": "safety", "/help": "help", "/support": "help", "/contact": "help", "/about": "party",
};

// Derive navigation from the actual headings so translations and deep links stay in sync.
export function LegalArticle({ children, crumb, art: artName }: { children: ReactNode; crumb?: [string, string]; art?: HeadArtName }) {
  const links: ReactNode[] = [];
  const art = artName ?? ART[crumb?.[1] ?? ""] ?? "docs";
  const content = Children.map(children, (child) => {
    // The page title gets a tinted head with a small drawing.
    if (isValidElement(child) && child.type === "h1")
      return (
        <header className="legal-head">
          {child}
          <HeadArt name={art} priority />
        </header>
      );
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
