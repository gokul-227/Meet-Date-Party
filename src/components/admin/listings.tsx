"use client";
// Admin listing modules: events, venues, organizers, communities, nightlife (creator-admin agent).
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui";
import { RemoteImg } from "@/components/remote-img";
import { api } from "@/lib/client";
import { CountChips, Empty, Failure, Filter, Head, Loading, Monogram, RowActions, Search, Status, Table, Toolbar, useAdmin, useConfirm, usePerms, when, UserIdentity, type Action, type UserCard } from "./kit";
import "./queue.css";

type EventRow = {
  id: string; slug: string; title: string; status: string; visibility: string; startsAt: string; endsAt?: string | null; category: string; tags: string[];
  isAdult: boolean; sourceKey: string | null; city: { name: string }; createdBy: UserCard; _count: { rsvps: number };
  description?: string; imageUrl?: string; createdAt?: string; venue?: { name: string; address: string } | null;
};
const EVENT_STATUS = [["PENDING_REVIEW", "Review queue"], ["PUBLISHED", "Published"], ["CANCELED", "Canceled"], ["REJECTED", "Rejected"], ["DRAFT", "Drafts"], ["", "All"]] as const;

/** Decisions that fit the event's state: a submission is published or rejected first; hiding and featuring
 *  only matter once it is live. Undo actions (Unhide, Unfeature) always stay available. */
export function eventActions(e: Pick<EventRow, "status" | "visibility" | "tags">): Action[] {
  const a: Action[] = [];
  const live = e.status === "PUBLISHED";
  if (!live) a.push({ key: "publish", label: "Publish", tone: "primary" });
  if (e.status === "PENDING_REVIEW") a.push({ key: "reject", label: "Reject", tone: "danger" });
  if (live) a.push({ key: "cancel", label: "Cancel", tone: "danger" });
  if (e.visibility === "UNLISTED") a.push({ key: "unhide", label: "Unhide" });
  else if (live) a.push({ key: "hide", label: "Hide" });
  if (e.tags.includes("featured")) a.push({ key: "unfeature", label: "Unfeature" });
  else if (live) a.push({ key: "feature", label: "Feature" });
  return a;
}
/** What each decision does, said once next to its button. Reject and Cancel reach the organiser with the note. */
const EVENT_DONE: Record<string, string> = {
  publish: "Published. The organiser was told.", reject: "Rejected. The organiser was told why.", cancel: "Canceled. The organiser was told why.",
  hide: "Hidden from lists and search; the link still works.", unhide: "Back in lists and search.", feature: "Featured.", unfeature: "No longer featured.",
};
const NEEDS_NOTE = new Set(["reject", "cancel"]);

function EventPanel({ e, onBack, onDone, onDelete }: { e: EventRow; onBack: () => void; onDone: (e: EventRow, key: string) => void; onDelete: (e: EventRow) => void }) {
  const can = usePerms().can("listings.manage");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  async function act(key: string) {
    if (NEEDS_NOTE.has(key) && !note.trim()) return setErr("Write a note first: the organiser reads it.");
    setErr(""); setBusy(key);
    try {
      await api(`admin-v2/events/${e.id}/${key}`, { note });
      onDone(e, key);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy("");
    }
  }
  const where = [e.venue?.name, e.venue?.address, e.city.name].filter(Boolean).join(", ");
  return (
    <article className="adm-q-decide" aria-labelledby={`ev-${e.id}`}>
      <button type="button" className="ui-btn ui-btn--ghost adm-q-back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Back to the list</button>
      {e.imageUrl && <RemoteImg className="adm-listing-img" src={e.imageUrl} alt="" width={640} height={360} sizes="(min-width: 960px) 40vw, 100vw" />}
      <h2 id={`ev-${e.id}`} tabIndex={-1}>{e.title}</h2>
      <p className="adm-w-actions"><Status value={e.status} />{e.isAdult && <span className="mdp-badge mdp-adult">18+</span>}{e.tags.includes("featured") && <span className="mdp-badge">featured</span>}{e.visibility !== "PUBLIC" && <span className="mdp-badge">{e.visibility.toLowerCase()}</span>}</p>
      <dl className="adm-q-facts">
        <div><dt>When</dt><dd>{when(e.startsAt)}{e.endsAt ? ` to ${when(e.endsAt)}` : ""}</dd></div>
        <div><dt>Where</dt><dd>{where || "—"}</dd></div>
        <div><dt>Kind</dt><dd>{e.category}</dd></div>
        <div><dt>From</dt><dd>{e.sourceKey ? `Import: ${e.sourceKey}` : e.createdBy ? <Link className="adm-link" href={`/admin/users?open=${e.createdBy.id}`}>{e.createdBy.name} (@{e.createdBy.username})</Link> : "—"}</dd></div>
        <div><dt>Going</dt><dd>{e._count.rsvps}</dd></div>
        {e.createdAt && <div><dt>Sent</dt><dd>{when(e.createdAt)}</dd></div>}
      </dl>
      {e.description ? <p className="adm-msg adm-listing-desc">{e.description}</p> : <p className="mdp-muted">No description.</p>}
      <a className="adm-link" href={`/events/${e.slug}`} target="_blank" rel="noreferrer">Open the event page</a>
      {can && (
        <div className="adm-q-form">
          <label className="adm-field">Note to the organiser <span className="mdp-muted">(needed to reject or cancel)</span>
            <textarea rows={3} maxLength={500} value={note} onChange={(x) => setNote(x.target.value)} />
          </label>
          <div className="adm-w-actions">
            {eventActions(e).map((a) => (
              <Button key={a.key} size="sm" variant={a.tone === "primary" ? "primary" : "secondary"} className={a.tone === "danger" ? "ui-btn--danger" : undefined} disabled={!!busy} onClick={() => act(a.key)}>{a.label}</Button>
            ))}
            <Button size="sm" variant="ghost" className="ui-btn--danger" onClick={() => onDelete(e)}>Delete…</Button>
          </div>
          {err && <p className="mdp-error" role="alert">{err}</p>}
        </div>
      )}
    </article>
  );
}

export function AdminEvents({ nightlife = false, query = "" }: { nightlife?: boolean; query?: string }) {
  const [status, setStatus] = useState<string>(query ? "" : nightlife ? "" : "PENDING_REVIEW");
  const [search, setSearch] = useState(query);
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const qs = new URLSearchParams({ ...(status && { status }), ...(search && { q: search }), ...(nightlife && { nightlife: "1" }) });
  const { data, error, loading, reload } = useAdmin<{ rows: EventRow[]; counts: Record<string, number> }>(`admin-v2/events?${qs}`);
  const del = useConfirm(() => { setPicked(null); setDone("Event deleted."); reload(); });
  const rows = data?.rows ?? [];
  const current = rows.find((r) => r.id === picked) ?? null;
  function decided(e: EventRow, key: string) {
    // Stay on the event while it still fits this list; otherwise open the next one.
    const stays = !status || (key === "publish" ? status === "PUBLISHED" : key === "reject" ? status === "REJECTED" : key === "cancel" ? status === "CANCELED" : true);
    const at = rows.findIndex((r) => r.id === e.id);
    const next = stays ? e : [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))].find((r) => r.id !== e.id) ?? null;
    setDone(`“${e.title}”: ${EVENT_DONE[key] ?? "Saved."}${!stays ? (next ? " The next one is showing." : " Nothing else here.") : ""}`);
    setPicked(next?.id ?? null);
    reload();
  }
  return (
    <section className={`adm-q${current ? " adm-q--picked" : ""}`} aria-label={nightlife ? "Nightlife events" : "Events"}>
      {!nightlife ? <Head title="Events" sub="Check what members send, then publish it or say why not." accent="teal" /> : <h2>Nightlife events</h2>}
      <Toolbar>
        <CountChips label={nightlife ? "Nightlife event status" : "Event status"} value={status} onChange={(v) => { setStatus(v); setPicked(null); }}
          options={EVENT_STATUS.map(([v, l]) => [v, l, v ? data?.counts[v] ?? 0 : undefined] as const)} />
        <Search value={search} onChange={setSearch} label={nightlife ? "Search nightlife events" : "Search events"} />
      </Toolbar>
      {done && <p className="adm-note adm-q-done" role="status"><CheckCircle2 size={16} aria-hidden="true" /> {done}</p>}
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
        <div className="adm-q-split">
          <div className="adm-q-list">
            <h2 className="adm-sr">Events ({rows.length})</h2>
            {!rows.length ? (
              <Empty title={status === "PENDING_REVIEW" ? "Nothing waiting for review" : "No events here"}>
                {status !== "" && <button type="button" className="ui-btn ui-btn--secondary" onClick={() => setStatus("")}>Show all events</button>}
              </Empty>
            ) : (
              <ol>
                {rows.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="adm-q-item" aria-current={picked === e.id} onClick={() => { setPicked(e.id); setDone(""); }}>
                      <span className="adm-q-item__top"><Status value={e.status} />{e.isAdult && <span className="mdp-badge mdp-adult">18+</span>}<span className="adm-q-item__when">{when(e.startsAt)}</span></span>
                      <strong className="adm-q-item__label">{e.title}</strong>
                      <span className="adm-q-item__meta">{e.city.name} · {e.sourceKey ? "import" : e.createdBy ? `@${e.createdBy.username}` : "—"} · {e._count.rsvps} going</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="adm-q-panel">
            {current ? (
              <EventPanel key={current.id + current.status + current.visibility + current.tags.join()} e={current} onBack={() => setPicked(null)} onDone={decided}
                onDelete={(e) => del.ask({ title: `Delete "${e.title}" permanently?`, text: "Saved items and source links are removed too. Hide it instead to keep it.", path: `console/events/${e.id}/delete`, danger: true, reason: "required", typeToConfirm: "DELETE", label: "Delete event" })} />
            ) : (
              <div className="adm-q-hint adm-q-hint--soft">
                <h2>{rows.length ? "Pick an event" : "Nothing to pick"}</h2>
                <p className="mdp-muted">Its details, the organiser and your choices show here.</p>
                {status === "PENDING_REVIEW" && rows.length > 0 && <Button variant="primary" onClick={() => setPicked(rows[0].id)}>Start with the oldest</Button>}
              </div>
            )}
          </div>
        </div>
      )}
      {del.dialog}
    </section>
  );
}

type VenueRow = {
  id: string; slug: string; name: string; category: string; status: string; adultOnly: boolean; sourceKey: string | null; address: string;
  city: { name: string }; claimedBy: UserCard; ratingAvg: number; ratingCount: number;
};
const VENUE_FILTER = [["PENDING_REVIEW", "Submissions"], ["CLAIMED", "Claimed"], ["ACTIVE", "Active"], ["HIDDEN", "Hidden"], ["REJECTED", "Rejected"], ["", "All"]] as const;

export function AdminVenues({ nightlife = false, query = "" }: { nightlife?: boolean; query?: string }) {
  const [filter, setFilter] = useState<(typeof VENUE_FILTER)[number][0]>(query ? "" : nightlife ? "ACTIVE" : "PENDING_REVIEW");
  const [search, setSearch] = useState(query);
  const qs = new URLSearchParams({
    ...(filter && filter !== "CLAIMED" && { status: filter }),
    ...(filter === "CLAIMED" && { claimed: "1" }),
    ...(search && { q: search }),
    ...(nightlife && { nightlife: "1" }),
  });
  const { data, error, loading, reload } = useAdmin<{ rows: VenueRow[]; counts: Record<string, number> }>(`admin-v2/venues?${qs}`);
  const actions = (v: VenueRow): Action[] => {
    const a: Action[] = [];
    if (v.status === "PENDING_REVIEW") a.push({ key: "approve", label: "Approve", tone: "primary", quick: true }, { key: "reject", label: "Reject", tone: "danger" });
    else if (v.status === "ACTIVE") a.push({ key: "hide", label: "Hide", tone: "danger" });
    else a.push({ key: "restore", label: "Restore", tone: "primary", quick: true });
    if (v.claimedBy) a.push({ key: "revoke-claim", label: "Revoke claim", tone: "danger" });
    return a;
  };
  return (
    <section aria-label={nightlife ? "Nightlife venues" : "Venues"}>
      {!nightlife ? (
        <Head title="Venues" sub="Check places members add, and who claims them." accent="teal">
          <Search value={search} onChange={setSearch} label="Search venues" />
        </Head>
      ) : (
        <><h2>Nightlife venues</h2><Search value={search} onChange={setSearch} label="Search nightlife venues"/></>
      )}
      <CountChips label="Venue filter" value={filter} onChange={(v) => setFilter(v as typeof filter)} options={VENUE_FILTER.map(([v, l]) => [v, l, v && v !== "CLAIMED" ? data?.counts[v] ?? 0 : undefined] as const)} />
      {filter === "CLAIMED" && <p className="mdp-muted">Claims are granted by the venue owner flow; here you can review who holds a claim and revoke it.</p>}
      <Table search={false} caption={nightlife ? "Nightlife venue list" : "Venue list"} head={["Venue", "City", "Status", "Source / claim", "Actions"]}>
        {loading || error || !data?.rows.length ? (
          <tr><td className="adm-empty-cell" colSpan={5}>
            {loading ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
              <Empty>No matching venues. Try another filter or check your imports. <button className="adm-link" onClick={reload}>Refresh</button></Empty>
            )}
          </td></tr>
        ) : data.rows.map((v) => (
            <tr key={v.id}>
              <td>
                <span className="adm-identity"><Monogram label={v.name} shape="square" /><a href={`/venues/${v.slug}`}>{v.name}</a></span>
                <div className="adm-meta">
                  {v.category.replace(/_/g, " ").toLowerCase()} {v.adultOnly && <span className="mdp-badge mdp-adult">18+</span>}{v.address && ` · ${v.address}`}
                </div>
              </td>
              <td>{v.city.name}</td>
              <td><Status value={v.status} /></td>
              <td>{v.claimedBy ? <span>Claimed by <UserIdentity user={v.claimedBy} /></span> : v.sourceKey ?? "User submission"}</td>
              <td><RowActions need="listings.manage" base={`admin-v2/venues/${v.id}`} actions={actions(v)} onDone={reload} /></td>
            </tr>
          ))}
      </Table>
    </section>
  );
}

export function AdminNightlife() {
  return (
    <>
      <Head title="Nightlife" sub="Clubs, bars and their nights, in one place." />
      <div className="mdp-card"><AdminVenues nightlife /></div>
      <div className="mdp-card"><AdminEvents nightlife /></div>
    </>
  );
}

type OrgRow = { id: string; slug: string; name: string; verified: boolean; website: string; sourceKey: string | null; owner: UserCard; city: { name: string } | null; _count: { events: number } };
export function AdminOrganizers() {
  const [verified, setVerified] = useState<"" | "0" | "1">("0");
  const [search, setSearch] = useState("");
  const qs = new URLSearchParams({ ...(verified && { verified }), ...(search && { q: search }) });
  const { data, error, loading, reload } = useAdmin<{ rows: OrgRow[] }>(`admin-v2/organizers?${qs}`);
  return (
    <section>
      <Head title="Organizers" sub="Verify organizers so their events show a verified badge.">
        <Search value={search} onChange={setSearch} label="Search organizers" />
      </Head>
      <Filter label="Verification" value={verified} options={[["0", "Unverified"], ["1", "Verified"], ["", "All"]] as const} onChange={setVerified} />
      <Table search={false} caption="Organizers" head={["Organizer", "City", "Events", "Owner", "Status", "Actions"]}>
        {loading || error || !data?.rows.length ? (
          <tr><td className="adm-empty-cell" colSpan={6}>
            {loading ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
              <Empty>No organizers here. Organizers are created by users publishing events and by event imports. <button className="adm-link" onClick={reload}>Refresh</button></Empty>
            )}
          </td></tr>
        ) : data.rows.map((o) => (
            <tr key={o.id}>
              <td><span className="adm-identity"><Monogram label={o.name} shape="square" /><a href={`/organizers/${o.slug}`}>{o.name}</a></span>{o.website && <div className="adm-meta">{o.website}</div>}</td>
              <td>{o.city?.name ?? "—"}</td>
              <td>{o._count.events}</td>
              <td>{o.owner ? <UserIdentity user={o.owner} /> : o.sourceKey ?? "—"}</td>
              <td><Status value={o.verified ? "VERIFIED" : "UNVERIFIED"} /></td>
              <td>
                <RowActions need="listings.manage" base={`admin-v2/organizers/${o.id}`} actions={[o.verified ? { key: "unverify", label: "Remove verification", tone: "danger" } : { key: "verify", label: "Verify", tone: "primary", quick: true }]} onDone={reload} />
              </td>
            </tr>
          ))}
      </Table>
    </section>
  );
}

