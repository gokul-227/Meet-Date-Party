import { signalAuthRequired } from "@/lib/client";

/** Typed error for dating API failures. `message` is always user-safe. */
export class DatingApiError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  constructor(message: string, status: number) {
    super(message);
    this.name = "DatingApiError";
    this.status = status;
    this.retryable = status === 0 || status === 408 || status === 429 || status >= 500;
  }
}

/** Why loading the dating profile failed: the service is down or busy, or the person has no dating access. */
export function profileLoadFailure(error: unknown): "unavailable" | "no-access" {
  return error instanceof DatingApiError && error.retryable ? "unavailable" : "no-access";
}

const UNAVAILABLE = "Dating is temporarily unavailable. Please try again in a moment.";

function friendlyMessage(status: number, serverError?: unknown): string {
  // The limiter answers with its own technical wording, so it never reaches the server-message rule below.
  if (status === 429) return "You are going a little fast. Wait a moment and try again.";
  if (typeof serverError === "string" && serverError && status < 500) return serverError;
  if (status === 0 || status >= 500) return UNAVAILABLE;
  if (status === 401) return "Please sign in to continue.";
  if (status === 403) return "You don't have access to this.";
  if (status === 404) return "We couldn't find that.";
  return "Request failed. Please try again.";
}

export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api/dating/v1" + path, {
      ...options,
      headers:
        options.body instanceof FormData
          ? options.headers
          : { "Content-Type": "application/json", ...options.headers },
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new DatingApiError(UNAVAILABLE, 0);
  }
  const text = await res.text().catch(() => "");
  const isJson = (res.headers.get("content-type") || "").includes("json");
  let data: any = null;
  if (text && (isJson || /^\s*[[{]/.test(text))) {
    try {
      data = JSON.parse(text, (key, value) =>
        key === "url" && typeof value === "string" && value.startsWith("/api/v1/")
          ? value.replace("/api/v1/", "/api/dating/v1/")
          : value,
      );
    } catch {
      data = null;
    }
  }
  if (res.status === 401 && options.method && options.method !== "GET") signalAuthRequired({ path: "dating" + path });
  if (!res.ok) throw new DatingApiError(friendlyMessage(res.status, data?.error), res.status);
  if (data === null && text) throw new DatingApiError(UNAVAILABLE, 502);
  return data as T;
}
export const post = (path: string, data: unknown = {}) =>
  api(path, { method: "POST", body: JSON.stringify(data) });
export const patch = (path: string, data: unknown) =>
  api(path, { method: "PATCH", body: JSON.stringify(data) });
/** The service answers 400 to a JSON request without a body, so one is always sent. */
export const remove = (path: string, data: unknown = {}) =>
  api(path, {
    method: "DELETE",
    body: JSON.stringify(data),
  });
export type Profile = {
  id: string;
  name: string;
  age?: number;
  bio: string;
  gender: string;
  city: string;
  distance?: number;
  interests: string[];
  verified: boolean;
  photos: {
    id: string;
    url: string;
    moderation_status?: "approved" | "pending" | "rejected";
  }[];
  attributes: Record<string, string>;
  [key: string]: any;
};
