"use client";
// Shared admin UI helpers (creator-admin agent).
import { Fragment, Children, cloneElement, createContext, isValidElement, useContext, useId, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { Permission } from "@/lib/admin/permissions";
import { Button, EmptyState, ErrorState, Modal, Skeleton } from "@/components/ui";
import type { EmptyArtName } from "@/components/artwork/empty-art";
import "./work.css";
import { Activity, BarChart3, Inbox, CalendarDays, CircleDollarSign, Database, LayoutDashboard, Newspaper, Settings, Shield, ShieldAlert, TrendingDown, TrendingUp, Users } from "lucide-react";

export type Accent = "blue" | "green" | "purple" | "orange" | "red" | "teal" | "pink" | "amber";

/** Deterministic colourful monogram bucket (0..5) from any string label/id. */
export function monogramTone(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 6;
}

export function Monogram({ label, shape = "round", size = "md" }: { label: string; shape?: "round" | "square"; size?: "md" | "lg" }) {
  // "@anna" and "(no name)" start with a sign, not with a letter people recognise.
  const clean = (label || "").replace(/^[^\p{L}\p{N}]+/u, "") || "?";
  const initial = clean.charAt(0).toUpperCase() || "?";
  const tone = monogramTone(clean);
  return (
    <span
      className={`adm-monogram adm-mono-${tone}${shape === "square" ? " adm-listing-mark" : ""}${size === "lg" ? " adm-monogram--lg" : ""}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

/** Picks the shared member-side drawing that matches what the empty list would hold. */
export function emptyArtFor(title: string): EmptyArtName {
  const n = title.toLowerCase();
  if (/match(ing)?\b.*(row|result|screen|filter)|no results|found|search/.test(n)) return "search";
  if (/dating|photo/.test(n)) return "heart";
  if (/nightlife|club|bar\b/.test(n)) return "night";
  if (/\bvenue|place|city|cities|countr|region|geo/.test(n)) return "place";
  if (/\bage\b|security|role|verif|permission|secret|key/.test(n)) return "lock";
  if (/event|outing|schedul|calendar|import|run|job|refresh/.test(n)) return "calendar";
  if (/ticket|support/.test(n)) return "ticket";
  if (/message|chat|slack/.test(n)) return "chat";
  if (/payment|charge|revenue|refund|payout|purchase|subscri|plan|billing|money|price/.test(n)) return "money";
  if (/post|comment|content|announcement|categor|page/.test(n)) return "post";
  if (/member|people|user|staff|creator|block|account|organi[sz]er|communit|duplicate/.test(n)) return "people";
  return "bell";
}

export function EmptyIllustration({ compact = false }: { compact?: boolean }) {
  return (
    <span className={compact ? "adm-empty-ico adm-empty-ico--sm" : "adm-empty-ico"} aria-hidden="true">
      <Inbox size={compact ? 18 : 24} />
    </span>
  );
}

export function CompactEmpty({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm-empty-compact">
      <EmptyIllustration compact />
      <p>{children}</p>
    </div>
  );
}

export function useAdmin<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const key = `${path}#${tick}`;
  useEffect(() => {
    let live = true;
    api<T>(path)
      .then((d) => live && (setData(d), setError("")))
      .catch((e: Error) => live && setError(e.message || "Could not load."))
      .finally(() => live && setLoadedKey(key));
    return () => {
      live = false;
    };
  }, [path, key]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading: loadedKey !== key, reload };
}

export const money = (cents: number, currency = "EUR") => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(cents / 100);
export const when = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) : "—";

/** "admin.report.resolve" -> "Report resolve": stored action and category names, readable for people. */
export const words = (key: string) => {
  const text = key.replace(/^admin\./, "").replace(/[._-]+/g, " ").trim().toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const ACTION_NOUN: Record<string, string> = {
  user: "Member", pii: "Private details", config: "Setting", flag: "Feature flag", ticket: "Support ticket",
  source: "Data source", job: "Refresh job", entitlement: "Access", billing: "Billing", block: "Block",
};
const ACTION_VERB: Record<string, string> = {
  create: "created", end: "ended", refund: "refunded", request: "requested", remove: "removed", seed: "added defaults",
  update: "updated", delete: "deleted", feature: "featured", unfeature: "unfeatured", official: "marked official",
  restore: "restored", set: "changed", approve: "approved", reject: "rejected", revoke: "revoked", open: "opened",
  resolve: "resolved", reset: "set back to default", run: "started", cancel: "cancelled", reveal: "revealed", dismiss: "dismissed", export: "exported",
  approved: "approved", rejected: "rejected", verified: "approved",
  role: "role changed", signout: "signed out everywhere", suspend: "suspended", unsuspend: "unsuspended",
};
/** "admin.report.resolve" -> "Report resolved"; unknown codes fall back to words(). */
export function actionWords(code: string) {
  const parts = code.replace(/^admin\./, "").split(".");
  const verb = ACTION_VERB[parts[parts.length - 1]];
  if (!verb || parts.length < 2) return words(code);
  const noun = parts.slice(0, -1).map((p) => ACTION_NOUN[p] ?? p).join(" ");
  const text = `${noun} ${verb}`.toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** How today's sign-ups compare with the daily average of the past week. Says nothing about an average of zero. */
export function signupHint(today: number, lastWeek: number) {
  const avg = lastWeek / 7;
  if (!lastWeek) return today ? "First sign-ups in 7 days" : "None in the past 7 days";
  const rounded = avg < 10 ? Math.round(avg * 10) / 10 : Math.round(avg);
  return `Since 00:00 UTC · ${today > avg ? "above" : today < avg ? "below" : "same as"} the 7-day average of ${rounded} a day`;
}

/** "2026-12-20" -> "20 Dec" */
export const shortDay = (day: string | undefined) =>
  day ? new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }) : "";

export function Loading({ rows = 5 }: { rows?: number }) {
  return (
    <div className="adm-loading" role="status" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={18} width={i % 2 ? "82%" : "100%"} />
      ))}
    </div>
  );
}
export function Failure({ error, retry }: { error: string; retry: () => void }) {
  return (
    <ErrorState title="Could not load this view" onRetry={retry} headingLevel={2}>
      {error}
    </ErrorState>
  );
}
/** `about` names what the list holds (its caption), so a generic title still gets the matching drawing. */
export function Empty({ children, title = "Nothing here", about = "" }: { children?: React.ReactNode; title?: string; about?: string }) {
  return (
    <EmptyState art={emptyArtFor(`${title} ${about}`)} title={title} headingLevel={2}>
      {children}
    </EmptyState>
  );
}

function moduleMeta(title: string): { Icon: typeof Activity; accent: Accent } {
  const n = title.toLowerCase();
  if (/overview|dashboard/.test(n)) return { Icon: LayoutDashboard, accent: "blue" };
  if (/queue|moderation/.test(n)) return { Icon: Shield, accent: "red" };
  if (/report|trust|safety|\bage\b|dating|block/.test(n)) return { Icon: Shield, accent: "purple" };
  if (/people|user|directory/.test(n)) return { Icon: Users, accent: "green" };
  if (/staff|role/.test(n)) return { Icon: Users, accent: "teal" };
  if (/creator/.test(n)) return { Icon: Users, accent: "purple" };
  if (/\b(event|venue|listing|outing|nightlife|communit|organizer|categor)/.test(n)) return { Icon: CalendarDays, accent: "teal" };
  if (/source|import|data|geo|duplicate|job|background/.test(n)) return { Icon: Database, accent: "pink" };
  if (/insight|analytics|usage|search|seo/.test(n)) return { Icon: BarChart3, accent: "blue" };
  if (/billing|revenue|payment|purchase|subscription|payout|refund|plan/.test(n)) return { Icon: CircleDollarSign, accent: "purple" };
  if (/content|post|comment/.test(n)) return { Icon: Newspaper, accent: "orange" };
  if (/operation|config|integrat|incident|support|ticket|security|flag|audit|announcement/.test(n)) return { Icon: Settings, accent: "amber" };
  return { Icon: Activity, accent: "blue" };
}

/**
 * Page head. Work screens get a compact head so the list or form starts near the top; only overviews
 * (Overview, Analytics, Revenue) pass `banner` for the large coloured band with art.
 */
export function Head({ title, children, sub, accent, banner = false }: { title: string; sub?: React.ReactNode; accent?: Accent; children?: React.ReactNode; banner?: boolean; compact?: boolean }) {
  const meta = moduleMeta(title);
  const Icon = meta.Icon;
  const tone = accent ?? meta.accent;
  return (
    <header className={`mdp-page-head adm-head adm-accent-${tone}${banner ? "" : " adm-head--compact"}`}>
      {banner && <span className="adm-head__art" aria-hidden="true"><Icon size={128} strokeWidth={1.4} /></span>}
      <div className="adm-title-group">
        <span className="adm-title-icon" aria-hidden="true"><Icon size={22} /></span>
        <div>
          <h1>{title}</h1>
          {sub && <p className="mdp-muted adm-sub">{sub}</p>}
        </div>
      </div>
      {children && <div className="adm-head-tools">{children}</div>}
    </header>
  );
}

/** Filter chips that carry their counts, so no separate row of count tiles is needed. */
export function CountChips({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string, number?])[]; onChange: (v: string) => void }) {
  return (
    <div className="mdp-chips adm-count-chips" role="group" aria-label={label}>
      {options.map(([v, l, n]) => (
        <button key={v || "all"} type="button" className="mdp-chip" aria-pressed={value === v} onClick={() => onChange(v)}>
          {l}{n != null && <b>{n}</b>}
        </button>
      ))}
    </div>
  );
}

export function Filter<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="mdp-chips" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v || "all"} type="button" className="mdp-chip" aria-pressed={value === v} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function Search({ value, onChange, label = "Search" }: { value: string; onChange: (v: string) => void; label?: string }) {
  const [draft, setDraft] = useState(value);
  const [submitted, setSubmitted] = useState(value);
  if (submitted !== value) {
    setSubmitted(value);
    setDraft(value);
  }
  const id = useId();
  return (
    <form
      className="adm-search"
      role="search"
      aria-label={label}
      onSubmit={(e) => {
        e.preventDefault();
        onChange(draft.trim());
      }}
    >
      <label className="adm-sr" htmlFor={id}>
        {label}
      </label>
      <input id={id} type="search" placeholder={label} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button className="mdp-btn">Search</button>
    </form>
  );
}

/** `quick`: an easy-to-reverse approval that acts on the click, without the reason dialog. */
export type Action = { consequence?: string; key: string; label: string; tone?: "primary" | "danger"; extra?: Record<string, unknown>; confirm?: boolean; quick?: boolean };

// Row actions: each opens a confirmation with an audit note, then POSTs to `${base}/${action}`.
export function RowActions({ base, need, actions, onDone }: { base: string; need: Permission; actions: Action[]; onDone: () => void }) {
  const allowed = usePerms().can(need);
  const [open, setOpen] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run(a: Action) {
    setBusy(true);
    setErr("");
    try {
      await api(`${base}/${a.key}`, { note, ...(a.extra ?? {}) });
      setOpen(null);
      setNote("");
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!allowed) return null;
  return (
    <div className="adm-actions">
      {open && (
        <Modal
          open
          title={open.label + "?"}
          onClose={() => !busy && setOpen(null)}
          footer={
            <>
              <Button disabled={busy} onClick={() => setOpen(null)}>
                Cancel
              </Button>
              <Button variant="primary" className={open.tone === "danger" ? "ui-btn--danger" : undefined} loading={busy} disabled={!note.trim()} onClick={() => run(open)}>
                {open.label}
              </Button>
            </>
          }
        >
          {open.consequence && <p>{open.consequence}</p>}
          <label className="adm-field">
            Reason (may be shared with the member, so do not name who reported them)
            <textarea required value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </label>
          {err && (
            <p className="mdp-error" role="alert">
              {err}
            </p>
          )}
        </Modal>
      )}
      {!open && err && <p className="mdp-error" role="alert">{err}</p>}
      {actions.map((a) => (
        <button
          key={a.label}
          className={`mdp-btn adm-sm ${a.tone === "danger" ? "adm-danger" : a.tone === "primary" ? "mdp-primary" : ""}`}
          disabled={busy}
          onClick={() => {
            setErr("");
            setNote("");
            if (a.quick) void run(a);
            else setOpen(a);
          }}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}

// Read only the displayed values for local search and detail views. Never inspect
// arbitrary record properties, action payloads or the result of a PII reveal.
function displayed(node: React.ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") return String(child);
      if (!isValidElement<{ children?: React.ReactNode; value?: string }>(child)) return "";
      if (child.type === Status || child.type === Masked) return child.props.value;
      if (child.type === Fragment) return displayed(child.props.children);
      if (typeof child.type !== "string" || ["button", "form", "input", "label"].includes(child.type)) return "";
      return displayed(child.props.children);
    })
    .join(" ")
    .trim();
}

type Part = { "data-sort"?: string; "data-text"?: string; children?: React.ReactNode; colSpan?: number; "data-label"?: string };
type TableProps = {
  filterBy?: string;
  head: string[];
  children: React.ReactNode;
  caption: string;
  serverPage?: boolean;
  search?: boolean;
  details?: boolean;
};
export function Table({ head, children, caption, filterBy, serverPage = false, search = !serverPage, details = true }: TableProps) {
  const [filter, setFilter] = useState("");
  const [choice, setChoice] = useState("");
  const [sort, setSort] = useState(0);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const rows = Children.toArray(children)
    .filter(isValidElement<Part>)
    .map((row) => {
      const cells = Children.toArray(row.props.children).filter(isValidElement<Part>);
      return { row, cells, values: cells.map((cell) => cell.props["data-text"] ?? displayed(cell.props.children)) };
    });
  const special = rows.some((r) => r.cells[0]?.props.colSpan);
  const columns = head.map((label, i) => ({ label, i })).filter(({ label }) => label && !["Actions", "Decide", "Outcome", "Select"].includes(label));
  const field = filterBy ? head.indexOf(filterBy) : -1;
  const options = field < 0 || special ? [] : [...new Set(rows.map((r) => r.values[field]).filter(Boolean))];
  const selectedOption = options.includes(choice) ? choice : "";
  const needle = filter.trim().toLowerCase();
  const matches = special
    ? rows
    : rows.filter((r) => (!selectedOption || r.values[field] === selectedOption) && r.values.join(" ").toLowerCase().includes(needle));
  const index = Math.abs(sort) - 1;
  if (!special && index >= 0) {
    const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    const sortValue = (r: (typeof rows)[number]) => r.cells[index]?.props["data-sort"] ?? r.values[index] ?? "";
    matches.sort((a, b) => Math.sign(sort) * compare.compare(sortValue(a), sortValue(b)));
  }
  const pages = Math.max(1, Math.ceil(matches.length / 20));
  const current = Math.min(page, pages);
  const visible = serverPage ? matches : matches.slice((current - 1) * 20, current * 20);
  const active = selected ? matches.find((r) => r.row.key === selected) : undefined;
  return (
    <>
      {serverPage && !special && index >= 0 && <small role="status">Sorted by {head[index]} on this page only</small>}
      {search && (
        <div className="adm-toolbar">
          <input
            type="search"
            aria-label={`Search loaded rows in ${caption}`}
            placeholder={serverPage ? "Search this page" : `Search ${caption.toLowerCase()}`}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
          />
          {filterBy && options.length > 1 && (
            <Select
              label={filterBy}
              value={selectedOption}
              options={[["", "All · " + filterBy], ...options.map((v) => [v, v.replaceAll("_", " ").toLowerCase()] as const)]}
              onChange={(v) => {
                setChoice(v);
                setPage(1);
              }}
            />
          )}
          {!special && <span className="mdp-muted">{matches.length === 1 ? "1 result" : `${matches.length} results`}</span>}
        </div>
      )}
      <div className="adm-table-wrap" role="region" aria-label={`${caption} table`} tabIndex={0}>
        <table className="adm-table">
          <caption className="adm-sr">{caption}</caption>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col" aria-sort={index === i ? (sort > 0 ? "ascending" : "descending") : undefined}>
                  {columns.some((c) => c.i === i) && !special ? (
                    <button
                      className="adm-sort"
                      title={serverPage ? "Sort this page" : "Sort loaded rows"}
                      onClick={() => {
                        setPage(1);
                        setSort(index !== i ? i + 1 : sort > 0 ? -i - 1 : 0);
                      }}
                    >
                      {h} <span aria-hidden="true">{index === i ? (sort > 0 ? "↑" : "↓") : "↕"}</span>
                    </button>
                  ) : (
                    h
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map(({ row, cells }) =>
              special
                ? row
                : cloneElement(
                    row,
                    {},
                    cells.map((cell, i) =>
                      cloneElement(
                        cell,
                        { "data-label": head[i] },
                        cell.props.children,
                        details && i === columns[0]?.i && (
                          <button className="adm-link adm-detail" onClick={() => setSelected(row.key)}>
                            Details
                          </button>
                        ),
                      ),
                    ),
                  ),
            )}
            {!visible.length && (
              <tr>
                <td className="adm-empty-cell" colSpan={head.length}>
                  <Empty title={filter ? "No matching rows" : "No records yet"} about={typeof caption === "string" ? caption : ""}>
                    {filter && <Button onClick={() => setFilter("")}>Clear search</Button>}
                  </Empty>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!serverPage && pages > 1 && <Pager page={current} pages={pages} total={matches.length} onPage={setPage} />}
      {active && (
        <Drawer title={caption} onClose={() => setSelected(null)}>
          <dl className="adm-dl">
            {columns.map(({ label, i }) => (
              <div key={i} className="adm-dl-row">
                <dt>{label}</dt>
                <dd>{active.values[i] || "—"}</dd>
              </div>
            ))}
          </dl>
        </Drawer>
      )}
    </>
  );
}

export function Status({ value }: { value: string }) {
  return <span className={`mdp-badge adm-st adm-st-${value.toLowerCase()}`}>{value.replace(/_/g, " ").toLowerCase()}</span>;
}

export type UserCard = { id: string; username: string; name: string; role?: string; suspended?: boolean } | null;
export const who = (u: UserCard | undefined) => (u ? `${u.name} (@${u.username})` : "—");
export function UserIdentity({ user }: { user: UserCard | undefined }) {
  if (!user) return "—";
  const label = user.name || user.username;
  return <span className="adm-identity"><Monogram label={label} /><span>{who(user)}</span></span>;
}

// ───────────── Console v3 primitives (tables with paging, drawers, confirm dialogs, KPIs, charts) ─────────────

export type Paged<T> = { rows: T[]; total: number; page: number; take: number; pages: number };

/** List state (search, filter, page) → query string; reloads when any part changes. */
export function useList<T>(base: string, initial: Record<string, string> = {}) {
  const [params, setParams] = useState<Record<string, string>>({ page: "1", ...initial });
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "")).toString();
  const res = useAdmin<Paged<T> & Record<string, unknown>>(`${base}?${qs}`);
  const set = (k: string, v: string) => setParams((p) => ({ ...p, [k]: v, ...(k === "page" ? {} : { page: "1" }) }));
  const reset = () => setParams({ page: "1", ...initial, q: "" });
  /** True when search or a filter differs from how the list opened. */
  const filtered = Object.entries(params).some(([k, v]) => k !== "page" && v !== (initial[k] ?? ""));
  return { ...res, params, set, reset, filtered };
}

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  return (
    <nav className="adm-pager" aria-label="Pagination">
      <span className="mdp-muted">
        {total.toLocaleString("en-GB")} total{pages > 1 && ` · page ${page} of ${pages}`}
      </span>
      {pages > 1 && (
        <>
          <button className="mdp-btn adm-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Previous
          </button>
          <button className="mdp-btn adm-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Next
          </button>
        </>
      )}
    </nav>
  );
}

/** Record details use the same keyboard and phone behavior as action dialogs. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal open title={title} onClose={onClose}>
      <div className="adm-drawer-body">{children}</div>
    </Modal>
  );
}

export type ConfirmSpec = {
  title: string;
  text?: string;
  /** Spelled-out consequences (spec 9.2), shown as a list above the reason field. */
  consequences?: string[];
  path: string;
  method?: "POST" | "PATCH";
  body?: Record<string, unknown>;
  danger?: boolean;
  reason?: "optional" | "required" | "none";
  typeToConfirm?: string; // e.g. DELETE
  label?: string;
  /** Needs a fresh email code (SEC-007 step-up); the server decides, this only shows the field up front. */
  stepUp?: boolean;
};

/** POST to /api/<path>, optionally with a step-up code header. Errors carry the HTTP status. */
export async function adminPost<T = unknown>(path: string, data: unknown, stepUpCode?: string, method: "POST" | "PATCH" = "POST"): Promise<T> {
  const r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(stepUpCode ? { "x-step-up-code": stepUpCode } : {}) },
    body: JSON.stringify(data ?? {}),
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error((v as { error?: string }).error || `Request failed (${r.status}).`), { status: r.status });
  return v as T;
}

/** Confirm dialog for every mutation (ui Modal): consequences, reason for the audit log, type-to-confirm, step-up code. */
export function ConfirmDialog({ spec, onClose, onDone }: { spec: ConfirmSpec; onClose: () => void; onDone: (result: unknown) => void }) {
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(!!spec.stepUp);
  const [sent, setSent] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const need = spec.reason ?? "required";
  const blocked =
    (need === "required" && reason.trim().length < 5) ||
    (!!spec.typeToConfirm && typed !== spec.typeToConfirm) ||
    (needCode && !/^\d{6}$/.test(code));
  async function sendCode() {
    setErr("");
    try {
      await adminPost("console/users/step-up", {});
      setSent("We emailed you a 6-digit code. It expires in 10 minutes.");
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  async function go() {
    setBusy(true);
    setErr("");
    try {
      const r = await adminPost(
        spec.path,
        { ...(spec.body ?? {}), ...(need !== "none" ? { reason } : {}), ...(spec.typeToConfirm ? { confirm: typed } : {}) },
        needCode ? code : undefined,
        spec.method,
      );
      onDone(r);
    } catch (e) {
      if ((e as { status?: number }).status === 428) setNeedCode(true);
      setErr((e as Error).message || "Failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={spec.title}
      footer={
        <>
          <Button onClick={onClose} disabled={busy} data-autofocus={spec.danger ? "" : undefined}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} disabled={blocked} onClick={go}>
            {spec.label ?? "Confirm"}
          </Button>
        </>
      }
    >
      <div className="adm-confirm-body">
        {spec.text && <p className="mdp-muted">{spec.text}</p>}
        {spec.consequences?.length ? (
          <div className={`adm-consequences ${spec.danger ? "adm-consequences--danger" : ""}`}>
            <strong>What happens</strong>
            <ul>
              {spec.consequences.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {need !== "none" && (
          <label className="adm-field">
            Reason {need === "required" ? "(at least 5 characters, recorded in the audit log)" : "(optional, recorded in the audit log)"}
            <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        )}
        {spec.typeToConfirm && (
          <label className="adm-field">
            <span>
              Type <code>{spec.typeToConfirm}</code> to confirm
            </span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
        )}
        {needCode && (
          <div className="adm-stepup">
            <label className="adm-field">
              Confirmation code from your email
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </label>
            <Button size="sm" onClick={sendCode} disabled={busy}>
              {sent ? "Send a new code" : "Email me a code"}
            </Button>
            {sent && (
              <p className="mdp-muted" role="status">
                {sent}
              </p>
            )}
          </div>
        )}
        {err && (
          <p className="mdp-error" role="alert">
            {err}
          </p>
        )}
      </div>
    </Modal>
  );
}

// ── Permissions (from GET console/me). Only hides controls; every API re-checks server-side. ──
type Me = { id?: string; tier: string | null; permissions: string[] };
let meCache: Promise<Me> | null = null;
/** The signed-in staff member's rights, given by the server page. Without a provider the kit asks console/me. */
export const StaffPerms = createContext<Me | null>(null);
export function usePerms() {
  const given = useContext(StaffPerms);
  const [asked, setMe] = useState<Me | null>(null);
  const me = given ?? asked;
  useEffect(() => {
    if (given) return;
    let live = true;
    (meCache ??= api<Me>("console/me").catch(() => ({ tier: null, permissions: [] }))).then((m) => live && setMe(m));
    return () => {
      live = false;
    };
  }, [given]);
  return { me: me?.id ?? null, tier: me?.tier ?? null, permissions: me?.permissions ?? [], can: (p: string) => !!me?.permissions.includes(p), ready: !!me };
}

/** Shows its children only to staff who hold permission `p`. The server checks again. */
export function Can({ p, children }: { p: Permission; children: React.ReactNode }) {
  return usePerms().can(p) ? <>{children}</> : null;
}

/** Masked value (email / IP). "Show" calls an audited reveal endpoint; the full value is never in list payloads. */
export function Masked({ value, reveal, field = "email", label }: { value: string; reveal?: string; field?: string; label: string }) {
  const [full, setFull] = useState<string | null>(null);
  const [err, setErr] = useState("");
  if (!value) return <span className="mdp-muted">—</span>;
  return (
    <span className="adm-masked">
      <span className={full ? "" : "adm-masked__v"}>{full ?? value}</span>
      {reveal && !full && (
        <button
          type="button"
          className="adm-link"
          aria-label={`Show ${label}`}
          title="Reveal (recorded in the audit log)"
          onClick={() =>
            adminPost<Record<string, string>>(reveal, {})
              .then((r) => setFull(r[field] ?? ""))
              .catch((e: Error) => setErr(e.message))
          }
        >
          Show
        </button>
      )}
      {err && <span className="mdp-error">{err}</span>}
    </span>
  );
}

/** Download text as a file (CSV export). */
export function download(name: string, text: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Hook: `ask(spec)` opens a ConfirmDialog; `dialog` must be rendered. */
export function useConfirm(onDone: (result: unknown) => void) {
  const [spec, setSpec] = useState<ConfirmSpec | null>(null);
  const dialog = spec ? (
    <ConfirmDialog
      spec={spec}
      onClose={() => setSpec(null)}
      onDone={(result) => {
        setSpec(null);
        onDone(result);
      }}
    />
  ) : null;
  return { ask: setSpec, dialog };
}

export function Kpi({
  label,
  value,
  hint,
  tone,
  accent,
  trend,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "ok" | "warn" | "bad";
  accent?: Accent;
  trend?: { label: string; direction: "up" | "down" | "flat" };
}) {
  const normalized = label.toLowerCase();
  const Icon = /report|moderation|incident|ticket|safety|flag/.test(normalized) ? ShieldAlert
    : /account|user|people|creator|staff|member|subscriber/.test(normalized) ? Users
      : /event|venue|listing|community|post|outing/.test(normalized) ? CalendarDays
        : /import|source|job|database|city|region|countr/.test(normalized) ? Database
          : /revenue|payment|purchase|subscription|payout|refund|price|total/.test(normalized) ? CircleDollarSign
            : /conversion|rate|sign-in|gate|prompt/.test(normalized) ? BarChart3 : Activity;
  const auto: Accent = Icon === ShieldAlert ? "red" : Icon === Users ? "green" : Icon === CalendarDays ? "pink"
    : Icon === Database ? "teal" : Icon === CircleDollarSign ? "purple" : Icon === BarChart3 ? "blue" : "orange";
  const cls = ["adm-kpi2", tone ? `adm-tone-${tone}` : "", `adm-accent-${accent ?? auto}`].filter(Boolean).join(" ");
  return (
    <div className={cls}>
      <div className="adm-kpi2-top">
        <span className="adm-kpi2-label">
          <span className="adm-kpi2-icon" aria-hidden="true"><Icon size={17} /></span>
          <span>{label}</span>
        </span>
        {trend && (
          <span className={`adm-trend adm-trend--${trend.direction}`}>
            {trend.direction === "up" ? <TrendingUp size={12} aria-hidden="true" /> : trend.direction === "down" ? <TrendingDown size={12} aria-hidden="true" /> : null}
            {trend.label}
          </span>
        )}
      </div>
      <strong className="adm-kpi2-value">{value}</strong>
      {hint && <span className="adm-kpi2-hint">{hint}</span>}
    </div>
  );
}

/** Daily column chart (SVG, token colours, accessible summary, real data only). */
export function Columns({ title, data, accent }: { title: string; data: { day: string; n: number }[]; accent?: Accent }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  const total = data.reduce((s, d) => s + d.n, 0);
  const avg = data.length ? Math.round((total / data.length) * 10) / 10 : 0;
  const w = 100 / Math.max(1, data.length);
  return (
    <figure className={`adm-chart${accent ? ` adm-accent-${accent}` : ""}`}>
      <figcaption>
        <span>{title}</span>
        <strong>{total.toLocaleString("en-GB")}</strong>
      </figcaption>
      {total === 0 ? (
        <CompactEmpty>No {title.toLowerCase()} recorded in this period.</CompactEmpty>
      ) : (
        <>
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={`${title}: ${total} over ${data.length} days, peak ${max}`}>
            {data.map((d, i) => {
              const barH = d.n > 0 ? Math.max(1.5, (d.n / max) * 38) : 0;
              return (
                <rect key={d.day} x={i * w + w * 0.14} width={w * 0.72} y={40 - barH} height={barH} rx={0.7}>
                  <title>{`${d.day}: ${d.n}`}</title>
                </rect>
              );
            })}
          </svg>
          <div className="adm-chart-axis">
            <span>{shortDay(data[0]?.day)}</span>
            <span>Peak {max.toLocaleString("en-GB")} · Avg {avg}/day</span>
            <span>{shortDay(data[data.length - 1]?.day)}</span>
          </div>
        </>
      )}
    </figure>
  );
}

const DONUT_COLORS = ["var(--brand)", "var(--cat-violet-fg)", "var(--cat-blue-fg)", "var(--cat-amber-fg)", "var(--cat-green-fg)", "var(--cat-orange-fg)"];

/** Ring / donut chart built from real data slices. */
export function Donut({ title, items, unit = "", accent }: { title: string; items: { label: string; value: number; color?: string }[]; unit?: string; accent?: Accent }) {
  const clean = items.filter((i) => i.value > 0);
  const total = clean.reduce((s, i) => s + i.value, 0);
  const r = 44;
  const c = 2 * Math.PI * r;
  const slices = clean.reduce<{ label: string; value: number; color: string; dash: number; offset: number }[]>((acc, item, i) => {
    const start = acc.length ? acc[acc.length - 1].offset + acc[acc.length - 1].dash : 0;
    const dash = total > 0 ? (item.value / total) * c : 0;
    acc.push({ label: item.label, value: item.value, color: item.color ?? DONUT_COLORS[i % DONUT_COLORS.length], dash, offset: start });
    return acc;
  }, []);
  return (
    <figure className={`adm-chart adm-donut-card${accent ? ` adm-accent-${accent}` : ""}`}>
      <figcaption>
        <span>{title}</span>
        <strong>{total.toLocaleString("en-GB")}{unit ? ` ${unit}` : ""}</strong>
      </figcaption>
      {total === 0 ? (
        <CompactEmpty>No data recorded yet.</CompactEmpty>
      ) : (
        <div className="adm-donut-wrap">
          <svg className="adm-donut" viewBox="0 0 120 120" role="img" aria-label={`${title}: ${slices.map((s) => `${s.label} ${s.value}`).join(", ")}`}>
            <circle cx="60" cy="60" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="18" />
            {slices.map((s) => (
              <circle
                key={s.label}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="18"
                strokeDasharray={`${s.dash} ${c - s.dash}`}
                strokeDashoffset={-s.offset}
                transform="rotate(-90 60 60)"
              >
                <title>{`${s.label}: ${s.value.toLocaleString("en-GB")} (${Math.round((s.value / total) * 100)}%)`}</title>
              </circle>
            ))}
            <text x="60" y="59" textAnchor="middle" className="adm-donut-center">
              {total.toLocaleString("en-GB")}
            </text>
            <text x="60" y="72" textAnchor="middle" className="adm-donut-sub">
              total
            </text>
          </svg>
          <ul className="adm-donut-legend">
            {slices.map((s) => (
              <li key={s.label}>
                <span className="adm-donut-swatch" style={{ background: s.color }} aria-hidden="true" />
                <span>{s.label}</span>
                <strong>{s.value.toLocaleString("en-GB")} ({Math.round((s.value / total) * 100)}%)</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </figure>
  );
}

export function Meter({ label, used, limit, unit }: { label: string; used: number; limit: number; unit: string }) {
  const p = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="adm-meter">
      <div className="adm-meter-top">
        <span>{label}</span>
        <span>
          {used.toLocaleString("en-GB")} / {limit.toLocaleString("en-GB")} {unit} · {p}%
        </span>
      </div>
      <div className="adm-meter-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={label}>
        <span className={p >= 90 ? "adm-bad" : p >= 70 ? "adm-warn" : ""} style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="adm-toolbar">{children}</div>;
}

export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (v: string) => void;
}) {
  return (
    <label className="adm-select">
      <span className="adm-sr">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Standard list body: loading / error / empty / rows + pager. */
export function ListBody<T>({
  state,
  cols,
  empty,
  row,
  caption,
  details = true,
  search = false,
}: {
  details?: boolean;
  search?: boolean;
  state: ReturnType<typeof useList<T>>;
  cols: string[];
  empty: string;
  caption: string;
  row: (r: T) => React.ReactNode;
}) {
  const { data, error, loading, reload, set } = state;
  return (
    <>
      <div className="adm-list" aria-busy={loading}>
        <Table caption={caption} head={cols} serverPage details={details} search={search}>
          {loading || error || !data?.rows.length ? (
            <tr>
              <td colSpan={cols.length} className="adm-empty-cell">
                {loading ? (
                  <Loading />
                ) : error ? (
                  <Failure error={error} retry={reload} />
                ) : (
                  <Empty title={state.filtered ? "Nothing matches this search or filter" : empty} about={caption}>
                    {state.filtered ? (
                      <Button onClick={state.reset}>Reset filters</Button>
                    ) : (
                      <Button onClick={reload}>Refresh</Button>
                    )}
                  </Empty>
                )}
              </td>
            </tr>
          ) : (
            data.rows.map(row)
          )}
        </Table>
      </div>
      {data && !error && !loading && data.total > 0 && (
        <Pager page={data.page} pages={Math.max(1, data.pages)} total={data.total} onPage={(p) => set("page", String(p))} />
      )}
    </>
  );
}
