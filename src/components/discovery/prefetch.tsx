"use client";
// Server-prefetched API payloads for the first render of a discovery page. The page (server component) computes the
// exact GET responses the client would request on mount and passes them here, so hydration renders the listing
// immediately instead of a skeleton. Hooks read a seed once (on mount, for the same path) and fetch normally after.
import { createContext, useContext } from "react";

import type { CityChoice } from "./shell-widgets";

/** city: the visitor's saved city (mdp_city cookie) resolved on the server, so the first render already uses it. */
export type Prefetched = { search: string; data: Record<string, unknown>; city?: CityChoice | null };
const Ctx = createContext<Prefetched>({ search: "", data: {} });

export function PrefetchProvider({ value, children }: { value: Prefetched; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Seeded payload for an API path (as passed to `api()`), or undefined. */
export function usePrefetched<T>(path: string | null): T | undefined {
  const ctx = useContext(Ctx);
  return path && Object.prototype.hasOwnProperty.call(ctx.data, path) ? (ctx.data[path] as T) : undefined;
}

/** City the server rendered with (from the mdp_city cookie), or null. */
export function usePrefetchCity(): CityChoice | null {
  return useContext(Ctx).city ?? null;
}

/** The request's query string as the server saw it (no leading "?"), stable between SSR and hydration. */
export function usePrefetchSearch() {
  return useContext(Ctx).search;
}
