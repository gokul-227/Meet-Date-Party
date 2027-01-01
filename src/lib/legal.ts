// Single source for the public contact address and legal links (owner decision 2026-12-04: no personal
// name or postal address anywhere on the site; email is the only contact channel).
export const CONTACT_EMAIL = "contact@meet-date-party.com";
/** The operator page lives at /impressum (kept for existing links) but is titled "Contact and legal notice"
 * (owner decision 2026-12-24: it lists only the brand and the email, so it is not presented as an Impressum). */
export const LEGAL_NOTICE_TITLE = "Contact and legal notice";
export const LEGAL_LINKS = [
  { href: "/about", label: "About" },
  { href: "/help", label: "Help centre" },
  { href: "/support", label: "Support" },
  { href: "/safety", label: "Safety" },
  { href: "/community-guidelines", label: "Community guidelines" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/cookies", label: "Cookies" },
  { href: "/accessibility", label: "Accessibility" },
  { href: "/contact", label: "Contact" },
  { href: "/impressum", label: LEGAL_NOTICE_TITLE },
] as const;

/** Our public page on LinkedIn: in the footer and in the structured data. */
export const LINKEDIN_URL = "https://www.linkedin.com/company/meet-date-party/";
