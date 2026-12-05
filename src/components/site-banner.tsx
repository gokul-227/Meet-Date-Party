"use client";
// Site-wide announcement (PlatformSetting site.maintenanceBanner via /api/banner; set in Configuration or with
// `/mdp announce create`). Cached for 5 minutes per tab so it costs at most one small request.
import { useEffect, useState } from "react";

const KEY = "mdp-banner";

export function SiteBanner() {
  const [text, setText] = useState("");
  useEffect(() => {
    try {
      const c = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { t: string; at: number } | null;
      if (c && Date.now() - c.at < 300_000) {
        void Promise.resolve(c.t).then(setText);
        return;
      }
    } catch {
      // ignore
    }
    fetch("/api/banner")
      .then((r) => (r.ok ? r.json() : { text: "" }))
      .then((d: { text?: string }) => {
        const t = d.text ?? "";
        setText(t);
        try {
          sessionStorage.setItem(KEY, JSON.stringify({ t, at: Date.now() }));
        } catch {
          // ignore
        }
      })
      .catch(() => {});
  }, []);
  if (!text) return null;
  return (
    <div role="status" className="mdp-site-banner" style={{ padding: "8px 16px", textAlign: "center", fontSize: 14, background: "var(--warning-bg, #fff4ce)", color: "var(--warning-fg, #3d2c00)" }}>
      {text}
    </div>
  );
}
