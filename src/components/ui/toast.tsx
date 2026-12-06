"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { X } from "lucide-react";

export type ToastTone = "neutral" | "success" | "error";
type Toast = { id: number; text: ReactNode; tone: ToastTone };
type Push = (text: ReactNode, tone?: ToastTone) => void;
const Ctx = createContext<Push | null>(null);
let seq = 0;

/** Mount once; `useToast()(message, tone)` shows a short, polite status message (errors are assertive). */
export function ToastProvider({ children, timeout = 5000 }: { children: ReactNode; timeout?: number }) {
  const [items, setItems] = useState<Toast[]>([]);
  const dismiss = (id: number) => setItems((l) => l.filter((t) => t.id !== id));
  const push = useCallback<Push>(
    (text, tone = "neutral") => {
      const id = ++seq;
      setItems((l) => [...l.slice(-2), { id, text, tone }]);
      window.setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), timeout);
    },
    [timeout],
  );
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="ui-toasts" role="region" aria-label="Status messages">
        {items.map((t) => (
          <div key={t.id} className={"ui-toast ui-toast--" + t.tone} role={t.tone === "error" ? "alert" : "status"}>
            <span className="ui-toast__text">{t.text}</span>
            <button type="button" className="ui-toast__close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

/** Returns the toast function; a no-op when no provider is mounted. */
export function useToast(): Push {
  return useContext(Ctx) ?? (() => {});
}
