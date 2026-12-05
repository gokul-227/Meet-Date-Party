/** Window event fired when an action came back 401: the sign-up gate (components/auth-gate) opens on it. */
export const AUTH_REQUIRED_EVENT = "mdp:auth-required";
export type AuthRequiredDetail = { path: string; body?: unknown };

export function signalAuthRequired(detail: AuthRequiredDetail) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<AuthRequiredDetail>(AUTH_REQUIRED_EVENT, { detail }));
}

export async function api<T = unknown>(
  path: string,
  data?: unknown,
): Promise<T> {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const v = await r.json();
  // Any action a signed-out visitor attempts opens the sign-up gate (safety net behind useRequireAuth).
  if (r.status === 401 && data !== undefined) signalAuthRequired({ path, body: data });
  if (!r.ok) throw Object.assign(Error(v.error), { status: r.status });
  return v as T;
}
