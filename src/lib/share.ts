// Share links for events, communities, outings and ideas. Pure and client-safe: no SDKs, no tracking parameters.
// The only thing ever added to a link is the member's own invite code (?ref=), see src/lib/invites.ts.

/** Adds an invite code to a same-site path and keeps its query and hash. */
export function withRef(path: string, code: string | null | undefined) {
  if (!code) return path;
  const [beforeHash, hash] = path.split("#", 2);
  const [base, query] = beforeHash.split("?", 2);
  const p = new URLSearchParams(query);
  p.set("ref", code);
  return `${base}?${p}${hash ? `#${hash}` : ""}`;
}

export type ShareContent = { url: string; title: string; text?: string };
const message = (c: ShareContent) => (c.text || c.title).trim();

/** WhatsApp's own click-to-chat link: opens the app or WhatsApp Web with the message filled in. */
export const whatsappHref = (c: ShareContent) => `https://wa.me/?text=${encodeURIComponent(`${message(c)}\n${c.url}`)}`;
/** Opens the visitor's mail app. Line breaks must be CRLF in mailto bodies (RFC 6068). */
export const mailtoHref = (c: ShareContent) =>
  `mailto:?subject=${encodeURIComponent(c.title)}&body=${encodeURIComponent(`${message(c)}\r\n\r\n${c.url}\r\n`)}`;
