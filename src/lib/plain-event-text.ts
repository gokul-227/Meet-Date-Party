/** Remove common Textile/Markdown formatting while retaining the written words. */
export function plainEventText(input: string): string {
  return input
    .replace(/(^|\n)[ \t]*h[1-6]\.[ \t]*/g, "$1")
    .replace(/\*\*?([^*]+)\*\*?/g, "$1")
    .replace(/__?([^_]+)__?/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([a-z]+)\s+([^\]]+)\]/gi, "$2")
    .replace(/^\s*>\s?/gm, "")
    .trim();
}
