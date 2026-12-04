"use client";
import Link from "next/link";
import { useRef, type KeyboardEvent, type ReactNode } from "react";

export type TabItem = { id: string; label: ReactNode; href?: string; icon?: ReactNode };

/**
 * Underline tabs. With `href` on items they render as links (route tabs, aria-current);
 * otherwise as an ARIA tablist driven by `value`/`onChange` (arrow keys move focus).
 */
export function Tabs({
  items,
  value,
  onChange,
  label,
  capitalize = false,
}: {
  items: TabItem[];
  value: string;
  onChange?: (id: string) => void;
  label: string;
  /** Title-case lower-case labels (e.g. raw category ids) with CSS. */
  capitalize?: boolean;
}) {
  const cls = capitalize ? "ui-tabs ui-tabs--capitalize" : "ui-tabs";
  const ref = useRef<HTMLDivElement>(null);
  const routed = items.every((i) => i.href);
  if (routed)
    return (
      <nav className={cls} aria-label={label}>
        {items.map((t) => (
          <Link
            key={t.id}
            href={t.href!}
            className="ui-tab"
            aria-selected={t.id === value}
            aria-current={t.id === value ? "page" : undefined}
          >
            {t.icon}
            {t.label}
          </Link>
        ))}
      </nav>
    );
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const idx = items.findIndex((i) => i.id === value);
    const next = items[(idx + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length];
    onChange?.(next.id);
    ref.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
  };
  return (
    <div className={cls} role="tablist" aria-label={label} ref={ref} onKeyDown={onKey}>
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          data-tab={t.id}
          className="ui-tab"
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          onClick={() => onChange?.(t.id)}
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  );
}
