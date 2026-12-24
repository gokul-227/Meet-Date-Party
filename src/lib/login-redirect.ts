// Builds the sign-in URL for a protected route, carrying a same-origin `next`
// (LIVE-017 / CODE-014). Anything that is not a plain same-origin path
// (absolute URLs, protocol-relative `//host`, `/\host`, control characters)
// falls back to no `next`, so the login flow uses its default.
export function safeNextPath(path: string | null | undefined): string | null {
  if (!path || path.length > 2048) return null;
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(path)) return null;
  if (path === "/login" || path.startsWith("/login?") || path === "/register") return null;
  return path;
}
export function loginRedirect(path: string | null | undefined): string {
  const next = safeNextPath(path);
  return next ? "/login?next=" + encodeURIComponent(next) : "/login";
}

// A visit to /welcome can itself trigger sign-up. Never repeat the wizard on exit.
export function welcomeDestination(path: string | undefined): string {
  const next = safeNextPath(path);
  return next && !/^\/(welcome|complete-profile)\/?([?#]|$)/.test(next) ? next : "/home";
}

export function profileDestination(path: string): string {
  const next = safeNextPath(path);
  if (!next || next === "/home" || /^\/complete-profile\/?([?#]|$)/.test(next)) return "/welcome?next=%2Fhome";
  return next;
}
