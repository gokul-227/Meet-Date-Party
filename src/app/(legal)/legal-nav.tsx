"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Accessibility, CircleHelp, Cookie, FileText, Headset, Info, LifeBuoy, Mail, Scale, ShieldCheck, Users } from "lucide-react";
import { LEGAL_LINKS } from "@/lib/legal";

const ICONS: Record<string, React.ReactNode> = {
  "/about": <Info size={20} />,
  "/help": <CircleHelp size={20} />,
  "/support": <Headset size={20} />,
  "/community-guidelines": <Users size={20} />,
  "/cookies": <Cookie size={20} />,
  "/accessibility": <Accessibility size={20} />,
  "/terms": <FileText size={20} />,
  "/privacy": <ShieldCheck size={20} />,
  "/safety": <LifeBuoy size={20} />,
  "/impressum": <Scale size={20} />,
  "/contact": <Mail size={20} />,
};

/** Left-hand help-centre style navigation for the legal pages. */
export function LegalNav() {
  const path = usePathname();
  const ref = useRef<HTMLUListElement>(null);
  // On phones the list is one scrollable row: centre the current page's chip (without scrolling the page itself).
  useEffect(() => {
    const ul = ref.current;
    const li = ul?.querySelector<HTMLElement>('[aria-current="page"]')?.parentElement;
    if (ul && li && ul.scrollWidth > ul.clientWidth) ul.scrollLeft = li.offsetLeft - (ul.clientWidth - li.offsetWidth) / 2;
  }, [path]);
  return (
    <nav className="legal-nav" aria-label="Legal and company pages">
      <h2>Help &amp; legal</h2>
      <ul ref={ref}>
        {LEGAL_LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} aria-current={path === l.href ? "page" : undefined}>
              <span className="legal-nav__icon" aria-hidden="true">
                {ICONS[l.href]}
              </span>
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
