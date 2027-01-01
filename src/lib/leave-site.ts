import { NextResponse } from "next/server";

/**
 * Sends the browser from a same-origin form POST to an external sign-in page.
 * A plain 303 does not work here: browsers apply the CSP `form-action 'self'` rule to every redirect that follows a
 * form, so the provider would be blocked. A 200 page ends the form navigation; the refresh is a new, allowed one.
 */
export function leaveSite(target: string) {
  const url = new URL(target);
  if (url.protocol !== "https:") throw new Error("External sign-in must use https");
  const href = url.href.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${href}"><title>Opening sign-in</title></head><body><h1>Opening sign-in</h1><p><a href="${href}">Continue to sign-in</a></p></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}
