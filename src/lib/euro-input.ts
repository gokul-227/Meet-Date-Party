// Euro price inputs: creators type euros with up to 2 decimals (e.g. 4.99 or 4,99); prices are stored as integer cents.
export const EURO_PATTERN = "\\d{1,7}([.,]\\d{1,2})?";
const RE = new RegExp(`^${EURO_PATTERN}$`);

/** Parses a euro amount to integer cents. Returns null for an empty string and NaN for an invalid one. */
export function euroToCents(input: string): number | null {
  const s = input.trim();
  if (s === "") return null;
  if (!RE.test(s)) return NaN;
  const [whole, frac = ""] = s.replace(",", ".").split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** Formats cents for a euro input field (1000 -> "10.00"). */
export function centsToEuro(cents: number | null | undefined): string {
  return cents == null ? "" : (cents / 100).toFixed(2);
}

/** Validates a euro input against an inclusive cents range; returns an error message or "" when valid. */
export function euroError(input: string, { min = 0, max = 100_000, required = true } = {}): string {
  const c = euroToCents(input);
  if (c === null) return required ? "Enter a price in euros, for example 4.99." : "";
  if (Number.isNaN(c)) return "Use euros with at most 2 decimals, for example 4.99.";
  if (c < min) return `The minimum is €${centsToEuro(min)}.`;
  if (c > max) return `The maximum is €${centsToEuro(max)}.`;
  return "";
}
