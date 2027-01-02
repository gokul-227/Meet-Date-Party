// Content-Security-Policy for pages (F078). Dependency-free: next.config.ts and src/proxy.ts both use it.
//
// Pages rendered for one request (signed in, staff, sign-in, dating, everything not edge-cached) get an enforced
// policy without 'unsafe-inline' for scripts: Next puts the per-request nonce on its own scripts, and the one inline
// script of ours (the theme script in app/layout.tsx) is allowed by its hash.
//
// Anonymous pages that Cloudflare may share (lib/edge-cache.ts) cannot carry a per-visitor nonce: everyone served
// from the edge copy would get the same one. Their inline scripts are Next's per-page data, so there is no fixed
// hash list either. They keep the enforced 'unsafe-inline' policy and also carry the nonce policy as Report-Only,
// nonced to match their own HTML, so the browser reports any inline script that is not Next's own (no noise on
// normal pages). When Next can hash its inline scripts, or the pages stop being shared, the Report-Only policy is
// the one to enforce.
const BEACON = "https://static.cloudflareinsights.com"; // Cloudflare Web Analytics (cookie-less), app/layout.tsx
const REST =
  "style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; media-src 'self' blob:; " +
  "connect-src 'self' https://cloudflareinsights.com; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

const evalIn = (dev: boolean) => (dev ? " 'unsafe-eval'" : ""); // React dev tooling only

/** The enforced policy of edge-cached pages and the default for every response the proxy does not set. */
export function sharedPagePolicy(dev: boolean): string {
  return `default-src 'self'; script-src 'self' 'unsafe-inline' ${BEACON}${evalIn(dev)}; ${REST}`;
}

/** The strict policy: scripts from this origin, the analytics beacon, Next's nonced scripts and hashed inline ones. */
export function noncePagePolicy(nonce: string, inlineHashes: readonly string[], dev: boolean): string {
  const hashes = inlineHashes.map((h) => ` 'sha256-${h}'`).join("");
  return `default-src 'self'; script-src 'self' 'nonce-${nonce}'${hashes} ${BEACON}${evalIn(dev)}; ${REST}`;
}

/** A fresh nonce (128 random bits, base64). */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/**
 * The "This week in <city>" widget (app/embed/[city]/route.ts): inline styles only, nothing else loads, no form,
 * and any website may frame it. Set by next.config.ts for /embed/<city> and by the route itself.
 */
export const EMBED_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; frame-ancestors *; base-uri 'none'; form-action 'none'";
