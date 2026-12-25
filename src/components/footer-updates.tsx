"use client";

import { useState } from "react";

export function FooterUpdates() {
  const [message, setMessage] = useState("Loading updates…");
  const [loading, setLoading] = useState(false);

  async function refresh() {
    if (loading) return;
    setLoading(true);
    setMessage("Loading updates…");
    try {
      const response = await fetch("/api/banner", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const { text } = await response.json();
      setMessage(text || "No announcements right now.");
    } catch {
      setMessage("Updates unavailable. Close and reopen to retry.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <a href="https://admin.meet-date-party.com/status">Service status</a>
      <details onToggle={(event) => { if (event.currentTarget.open) void refresh(); }}>
        <summary style={{ cursor: "pointer" }}>What’s new</summary>
        <p role="status">{message}</p>
      </details>
    </div>
  );
}
