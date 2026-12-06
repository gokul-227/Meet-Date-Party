// Single source for the public contact address and legal links (owner decision 2026-12-04: no personal
// name or postal address anywhere on the site; email is the only contact channel).
export const CONTACT_EMAIL = "contact@meet-date-party.com";
export const LEGAL_LINKS = [
  { href: "/about", label: "About" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/safety", label: "Safety" },
  { href: "/impressum", label: "Legal notice" },
  { href: "/contact", label: "Contact" },
] as const;
