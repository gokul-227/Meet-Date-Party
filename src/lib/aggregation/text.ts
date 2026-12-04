// Text cleaning helpers (pattern from RAP aggregators/base.py): NFC, collapse whitespace, strip HTML.
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

export function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    const k = e.toLowerCase();
    if (k.startsWith("#x")) return safeChar(parseInt(k.slice(2), 16), m);
    if (k.startsWith("#")) return safeChar(parseInt(k.slice(1), 10), m);
    return ENTITIES[k] ?? m;
  });
}
function safeChar(code: number, fallback: string) {
  try {
    return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : fallback;
  } catch {
    return fallback;
  }
}

export function cleanText(v: unknown, max = 4000): string {
  if (v === null || v === undefined) return "";
  return String(v).normalize("NFC").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** HTML to readable plain text: block tags become line breaks, everything else is dropped. */
export function cleanRichText(v: unknown, max = 8000): string {
  if (!v) return "";
  const s = String(v)
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(s)
    .normalize("NFC")
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, max);
}

export const httpOrEmpty = (v: unknown) => {
  const s = cleanText(v, 2000);
  return /^https?:\/\//i.test(s) ? s : "";
};
