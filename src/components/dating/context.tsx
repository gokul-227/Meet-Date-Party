"use client";
// Shared state for the dating screens: the member's own profile, realtime revision, and the match list.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { SocialUser } from "../social-shell";
import { api, type Profile } from "./api";

export const SocialContext = createContext<SocialUser | null>(null);

export type AppContext = {
  me: Profile | null;
  reload: () => Promise<void>;
  /** Goes up on every realtime event; loaders refetch when it changes. */
  revision: number;
  socket: React.RefObject<WebSocket | null>;
  /** Conversation id where the other person is typing now, or "". */
  typing: string;
};
export const DatingContext = createContext<AppContext>(null!);
export const useApp = () => useContext(DatingContext);

export type Match = {
  id: string;
  conversation_id: string;
  peer_id: string;
  created_at: string;
  unread: number;
  message_count: number;
  state: "active" | "pending" | "expired";
  expires_at: string | null;
  can_extend: boolean;
  can_message: boolean;
  message_first_rule: boolean;
  profile: Profile;
};
export type Loaded<T> = { data: T | null; error: string; status: number; loading: boolean; reload: () => Promise<void> };

/**
 * Loads `url` (skipped when null). `loading` is true until the first response for the current url. Answers for an
 * older url are dropped, so switching tab, page or chat never shows the previous list under the new heading.
 */
export function retainOnLoadError(status: number) {
  return ![400, 401, 403, 404, 410].includes(status);
}

export function useLoad<T = any>(url: string | null): Loaded<T> {
  const { revision } = useApp();
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string; status: number }>({
    url: null,
    data: null,
    error: "",
    status: 0,
  });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (url === null) return;
    const ticket = ++latest.current;
    try {
      const data = await api<T>(url);
      if (ticket === latest.current) setState({ url, data, error: "", status: 200 });
    } catch (e: any) {
      if (ticket === latest.current)
        setState((s) => ({
          url,
          data: s.url === url && retainOnLoadError(e.status) ? s.data : null,
          error: e.message || "Something went wrong. Please try again.",
          status: e.status ?? 0,
        }));
    }
  }, [url]);
  useEffect(() => {
    void reload();
  }, [reload, revision]);
  const current = state.url === url;
  return {
    data: current ? state.data : null,
    error: current ? state.error : "",
    status: current ? state.status : 0,
    loading: url !== null && !current,
    reload,
  };
}

/** How many matches one page holds. The shell loads the first page once and every screen shares it. */
export const MATCH_PAGE = 50;
export const MatchesContext = createContext<Loaded<{ items: Match[] }>>(null!);
export const useMatches = () => useContext(MatchesContext);
export const unreadChats = (items?: Match[]) => (items || []).reduce((n, m) => n + (m.unread || 0), 0);

/** What a profile still needs before it can appear in Discover (same rules as the server). */
export function profileChecklist(me: Profile) {
  const photos = me.photos || [];
  const approved = photos.some((x) => x.moderation_status === "approved");
  const waiting = !approved && photos.some((x) => x.moderation_status === "pending");
  return [
    { key: "email", label: "Confirm your email", done: Boolean(me.email_verified), step: null, note: "" },
    { key: "name", label: "Add your first name", done: Boolean(me.name), step: 1, note: "" },
    {
      key: "location",
      label: "Share your area",
      done: Boolean(me.location_consent && me.latitude !== null && me.longitude !== null),
      step: 5,
      note: "",
    },
    { key: "bio", label: "Write a few words about you", done: Boolean(me.bio), step: 8, note: "" },
    { key: "interests", label: "Pick at least one interest", done: Boolean(me.interests?.length), step: 9, note: "" },
    {
      key: "photo",
      label: "Add a photo of you",
      done: approved,
      step: 10,
      note: waiting ? "Our team is checking your photo. This step completes when it is approved." : "",
    },
  ];
}

/** Onboarding step to open first: the one in the link when valid, otherwise where the member stopped. */
export function startStep(wanted: string | null, saved: number) {
  const n = wanted && /^\d{1,2}$/.test(wanted) ? Number(wanted) : saved;
  return Math.max(0, Math.min(n, 12));
}
