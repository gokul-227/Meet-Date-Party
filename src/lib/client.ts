/** Window event fired when an action came back 401: the sign-up gate (components/auth-gate) opens on it. */
export const AUTH_REQUIRED_EVENT = "mdp:auth-required";
export type AuthRequiredDetail = { path: string; body?: unknown };

export function signalAuthRequired(detail: AuthRequiredDetail) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<AuthRequiredDetail>(AUTH_REQUIRED_EVENT, { detail }));
}

function fallbackMessage(status: number): string {
  if (status === 429) return "Too many requests. Please wait a minute and try again.";
  if (status === 401) return "Please sign in or join free to continue.";
  if (status === 403) return "You don't have permission to do that.";
  if (status === 404) return "We couldn't find what you were looking for.";
  if (status >= 500) return "The server is temporarily unavailable. Please try again in a moment.";
  return "Something went wrong. Please try again.";
}

export async function api<T = unknown>(
  path: string,
  data?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  let r: Response;
  try {
    r = await fetch(
      "/api/" + path,
      data !== undefined
        ? {
            method: "POST",
            headers: { ...extraHeaders, "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {},
    );
  } catch {
    throw Object.assign(
      Error("Could not reach Meet-Date-Party. Check your internet connection and try again."),
      { status: 0 },
    );
  }
  const text = await r.text();
  let v: unknown = null,
    parsed = false;
  if (text) {
    try {
      v = JSON.parse(text);
      parsed = true;
    } catch {
      v = null;
    }
  }
  // Any action a signed-out visitor attempts opens the sign-up gate (safety net behind useRequireAuth).
  if (r.status === 401 && data !== undefined) signalAuthRequired({ path, body: data });
  if (!r.ok) {
    const serverError =
      v && typeof v === "object" && "error" in v && typeof (v as { error?: unknown }).error === "string"
        ? (v as { error: string }).error
        : "";
    throw Object.assign(Error(serverError || fallbackMessage(r.status)), { status: r.status, data: v });
  }
  // A JSON `null` is an answer ("me" for signed-out visitors); only an empty or broken body is an error.
  if (!parsed) {
    throw Object.assign(Error("Unexpected empty response from the server. Please try again."), { status: r.status });
  }
  return v as T;
}
