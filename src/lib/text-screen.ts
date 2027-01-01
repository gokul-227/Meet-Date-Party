// Blocked-term matching, with no dependencies so the dating service can use it too (modules/dating).
// The term list is configured in PlatformSetting `moderation.blockedTerms` (Admin > Config).

export const DEFAULT_BLOCKED_TERMS: string[] = []; // intentionally empty: operators configure terms per market

const normalize = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[0@]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/[5$]/g, "s")
    .replace(/7/g, "t");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Whole-word, case/diacritic/leet-insensitive match. Multi-word terms match across any whitespace or punctuation.
export function screenText(text: string, terms: string[]) {
  const hay = normalize(text);
  const hits: string[] = [];
  for (const raw of terms) {
    const term = normalize(raw.trim());
    if (!term) continue;
    const pattern = term.split(/\s+/).map(escape).join("[\\s\\W_]+");
    if (new RegExp(`(^|[^a-z0-9])${pattern}($|[^a-z0-9])`, "u").test(hay)) hits.push(raw);
  }
  return { ok: hits.length === 0, hits };
}

export function parseTerms(value: unknown): string[] {
  if (!Array.isArray(value)) return DEFAULT_BLOCKED_TERMS;
  return value.filter((v): v is string => typeof v === "string" && v.trim().length > 0).slice(0, 2000);
}
