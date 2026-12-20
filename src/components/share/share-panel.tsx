"use client";
// The ways to send a link: the device's own share sheet, copy, WhatsApp and email. Plain links only, no SDKs.
import { useId, useRef, useState } from "react";
import { Check, Copy, Mail, MessageCircle, Share2 } from "lucide-react";
import { mailtoHref, whatsappHref, type ShareContent } from "@/lib/share";
import "./share.css";

export function SharePanel({ url, title, text }: ShareContent) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const native = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNote({ ok: true, text: "Link copied" });
    } catch {
      // No clipboard permission (or plain http): select the text so it can be copied by hand.
      input.current?.focus();
      input.current?.select();
      setNote({ ok: false, text: "Copying is blocked here. The link is selected, so you can copy it yourself." });
    }
  }
  async function share() {
    try {
      await navigator.share({ title, text: text || title, url });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setNote({ ok: false, text: "Your device could not open its share menu. Copy the link instead." });
    }
  }
  return (
    <div className="share-panel">
      <label className="share-panel__label" htmlFor={id}>
        Link
      </label>
      <div className="share-panel__link">
        <input id={id} ref={input} readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="ui-btn ui-btn--primary" onClick={copy}>
          {note?.ok ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />} {note?.ok ? "Copied" : "Copy link"}
        </button>
      </div>
      <div className="share-panel__ways">
        {native && (
          <button type="button" onClick={share}>
            <span className="share-ico share-ico--native" aria-hidden="true">
              <Share2 size={20} />
            </span>
            Share with an app
          </button>
        )}
        <a href={whatsappHref({ url, title, text })} target="_blank" rel="noopener noreferrer">
          <span className="share-ico share-ico--wa" aria-hidden="true">
            <MessageCircle size={20} />
          </span>
          WhatsApp
        </a>
        <a href={mailtoHref({ url, title, text })}>
          <span className="share-ico share-ico--mail" aria-hidden="true">
            <Mail size={20} />
          </span>
          Email
        </a>
      </div>
      <p className="share-panel__note" role="status">
        {note?.text}
      </p>
    </div>
  );
}
