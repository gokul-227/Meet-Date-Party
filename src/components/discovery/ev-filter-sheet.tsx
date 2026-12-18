"use client";
import { Modal } from "@/components/ui/modal";
// Reusable faceted filter dialog (bottom sheet on mobile): searchable options with
// upcoming counts, multi-select, sticky footer with Reset and a live "Show N results" button.
import { useEffect, useState } from "react";
import { Check } from "lucide-react";

export type FacetOption = { value: string; label: string; count?: number };

export function FilterSheet({
  title,
  options,
  selected,
  multi = true,
  onApply,
  onClose,
  countFor,
  children,
}: {
  title: string;
  options: FacetOption[];
  selected: string[];
  multi?: boolean;
  onApply: (v: string[]) => void;
  onClose: () => void;
  /** Live result count for a draft selection (debounced). */
  countFor?: (draft: string[]) => Promise<number>;
  children?: React.ReactNode;
}) {
  const [draft, setDraft] = useState<string[]>(selected),
    [search, setSearch] = useState(""),
    [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!countFor) return;
    let live = true;
    const t = setTimeout(() => countFor(draft).then((n) => live && setCount(n)).catch(() => live && setCount(null)), 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [draft, countFor]);
  const shown = options
    .filter((o) => o.label.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (a.count === 0 ? 1 : 0) - (b.count === 0 ? 1 : 0));
  const toggle = (v: string) => setDraft((d) => (d.includes(v) ? d.filter((x) => x !== v) : multi ? [...d, v] : [v]));
  return (
    <Modal open onClose={onClose} title={title}>
      <div className="fs-panel">
        {children}
        {options.length > 0 && (
          <>
            <input name="search" className="fs-search" aria-label={`Search ${title.toLowerCase()}`} placeholder={`Search ${title.toLowerCase()}`} value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="fs-sub">
              <span>
                All {title.toLowerCase()} ({options.length})
              </span>
              <span>Upcoming events</span>
            </div>
            <ul className="fs-list" role="listbox" aria-multiselectable={multi} aria-label={title}>
              {shown.map((o) => {
                const on = draft.includes(o.value);
                return (
                  <li key={o.value}>
                    <button role="option" aria-selected={on} className={"fs-opt" + (o.count === 0 ? " fs-zero" : "")} onClick={() => toggle(o.value)}>
                      <span className="fs-check" aria-hidden>
                        {on && <Check size={14} />}
                      </span>
                      <span className="fs-name">{o.label}</span>
                      {o.count !== undefined && <span className="fs-count">{o.count}</span>}
                    </button>
                  </li>
                );
              })}
              {!shown.length && <li className="mdp-muted">No matches.</li>}
            </ul>
          </>
        )}
        <footer className="fs-foot">
          <button className="mdp-btn" disabled={!draft.length} onClick={() => setDraft([])}>
            Reset
          </button>
          <button
            className="mdp-btn mdp-primary"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
          >
            {count === null ? "Show results" : `Show ${count} result${count === 1 ? "" : "s"}`}
          </button>
        </footer>
      </div>
    </Modal>
  );
}
