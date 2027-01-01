// The accent colours of src/app/tokens.css, for the places CSS custom properties cannot reach:
// e-mails, share images (next/og), the web manifest and the browser theme colour.
// Keep these in step with tokens.css; tests/brand-colors.test.ts checks that they match.
export const BRAND = {
  /** Filled buttons and marks; white text on it is 4.8:1. */
  fill: "#e4004f",
  /** Accent text and links on white or the grey page (6.3:1 / 5.7:1). */
  text: "#c0003f",
  /** Deep accent for large share-card backgrounds with small light text on top (7.7:1 with white). */
  deep: "#a80036",
  /** Soft tint behind dark text. */
  soft: "#fff0f4",
  /** Dark theme surface of the top bar. */
  darkSurface: "#252728",
} as const;
