// Personal invite codes in links (?ref=CODE). Client-safe. Nothing is stored on the visitor's device: the code lives
// in the URL, and in page memory while the visitor browses. Server half: src/lib/invites-server.ts.
import { withRef } from "@/lib/share";

/** 10 characters without look-alikes (no 0/o, 1/i/l). */
export const INVITE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const INVITE_CODE = /^[2-9a-hjkmnp-z]{10}$/;
export const isInviteCode = (v: unknown): v is string => typeof v === "string" && INVITE_CODE.test(v);

/** Splits a same-site path into the path without `ref` and the code (null when missing or malformed). */
export function splitRef(path: string): { path: string; ref: string | null } {
  const [beforeHash, hash] = path.split("#", 2);
  const [base, query] = beforeHash.split("?", 2);
  if (!query) return { path, ref: null };
  const p = new URLSearchParams(query);
  if (!p.has("ref")) return { path, ref: null };
  const ref = p.get("ref");
  p.delete("ref");
  const q = p.toString();
  return { path: base + (q ? `?${q}` : "") + (hash ? `#${hash}` : ""), ref: isInviteCode(ref) ? ref : null };
}

let remembered: string | null = null;
/** Reads ?ref= from the address bar (if any) and returns the code of this visit. */
export function captureRef(search = typeof window === "undefined" ? "" : window.location.search) {
  const ref = new URLSearchParams(search).get("ref");
  if (isInviteCode(ref)) remembered = ref;
  return remembered;
}
/** "Join without the invite": drops the code from memory and from the address bar. */
export function forgetRef() {
  remembered = null;
  if (typeof window === "undefined") return;
  const cur = window.location.pathname + window.location.search + window.location.hash;
  const { path } = splitRef(cur);
  if (path !== cur) window.history.replaceState(window.history.state, "", path);
}
/** Adds this visit's code to the page a visitor returns to after signing up. */
export const carryRef = (next: string) => (remembered && !splitRef(next).ref ? withRef(next, remembered) : next);

export const joinHref = (code: string, next?: string) => `/join?ref=${code}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
