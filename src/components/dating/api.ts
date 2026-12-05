import { signalAuthRequired } from "@/lib/client";
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch("/api/dating/v1" + path, {
    ...options,
    headers:
      options.body instanceof FormData
        ? options.headers
        : { "Content-Type": "application/json", ...options.headers },
  });
  const data = JSON.parse(await res.text(), (key, value) =>
    key === "url" && typeof value === "string" && value.startsWith("/api/v1/")
      ? value.replace("/api/v1/", "/api/dating/v1/")
      : value,
  );
  if (res.status === 401 && options.method && options.method !== "GET") signalAuthRequired({ path: "dating" + path });
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
export const post = (path: string, data: unknown = {}) =>
  api(path, { method: "POST", body: JSON.stringify(data) });
export const patch = (path: string, data: unknown) =>
  api(path, { method: "PATCH", body: JSON.stringify(data) });
export const remove = (path: string, data?: unknown) =>
  api(path, {
    method: "DELETE",
    body: data ? JSON.stringify(data) : undefined,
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
