"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";

export type MenuItem =
  | { label: string; icon?: ReactNode; href: string; danger?: boolean }
  | { label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean }
  | "separator";

/**
 * Menu button + popup. Closes on outside click, Escape and selection; arrow keys move between items.
 * `trigger` renders the button: it receives the props to spread onto it.
 */
export function Dropdown({
  trigger,
  items,
  align = "right",
  children,
}: {
  trigger: (props: {
    onClick: () => void;
    "aria-expanded": boolean;
    "aria-haspopup": "menu";
    "aria-controls": string;
  }) => ReactNode;
  items?: MenuItem[];
  align?: "left" | "right";
  /** Custom menu body instead of (or after) `items`. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  useEffect(() => {
    if (open) box.current?.querySelector<HTMLElement>(".ui-menu [role=menuitem]")?.focus();
  }, [open]);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      box.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const els = [...(box.current?.querySelectorAll<HTMLElement>(".ui-menu [role=menuitem]") ?? [])];
    if (!els.length) return;
    e.preventDefault();
    const i = els.indexOf(document.activeElement as HTMLElement);
    els[(i + (e.key === "ArrowDown" ? 1 : els.length - 1)) % els.length].focus();
  };
  return (
    <div className="ui-dropdown" ref={box} onKeyDown={onKey}>
      {trigger({ onClick: () => setOpen((o) => !o), "aria-expanded": open, "aria-haspopup": "menu", "aria-controls": id })}
      {open && (
        <div id={id} className={cx("ui-menu", align === "left" && "ui-menu--left")} role="menu">
          {items?.map((it, i) =>
            it === "separator" ? (
              <div key={i} className="ui-menu__sep" role="separator" />
            ) : "href" in it ? (
              <Link
                key={i}
                role="menuitem"
                href={it.href}
                className={cx("ui-menu__item", it.danger && "ui-menu__item--danger")}
                onClick={() => setOpen(false)}
              >
                {it.icon && <span className="ui-menu__icon">{it.icon}</span>}
                {it.label}
              </Link>
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                className={cx("ui-menu__item", it.danger && "ui-menu__item--danger")}
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
              >
                {it.icon && <span className="ui-menu__icon">{it.icon}</span>}
                {it.label}
              </button>
            ),
          )}
          {children}
        </div>
      )}
    </div>
  );
}
