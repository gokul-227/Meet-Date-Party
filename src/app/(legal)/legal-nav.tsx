"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Info, LifeBuoy, Mail, Scale, ShieldCheck } from "lucide-react";
import { LEGAL_LINKS } from "@/lib/legal";

const ICONS: Record<string, React.ReactNode> = {
  "/about": <Info size={20} />,
  "/terms": <FileText size={20} />,
  "/privacy": <ShieldCheck size={20} />,
  "/safety": <LifeBuoy size={20} />,
  "/impressum": <Scale size={20} />,
  "/contact": <Mail size={20} />,
};

/** Left-hand help-centre style navigation for the legal pages. */
export function LegalNav() {
  const path = usePathname();
  return (
    <nav className="legal-nav" aria-label="Legal and company pages">
      <h2>Help &amp; legal</h2>
      <ul>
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
