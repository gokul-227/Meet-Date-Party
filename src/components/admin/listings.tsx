"use client";
// Admin listing modules: events, venues, organizers, communities, nightlife (creator-admin agent).
import { useState } from "react";
import { Empty, Failure, Filter, Head, Loading, RowActions, Search, Status, Table, useAdmin, useConfirm, when, who, type Action, type UserCard } from "./kit";

type EventRow = {
  id: string; slug: string; title: string; status: string; visibility: string; startsAt: string; category: string; tags: string[];
  isAdult: boolean; sourceKey: string | null; city: { name: string }; createdBy: UserCard; _count: { rsvps: number };
};
const EVENT_STATUS = [["PENDING_REVIEW", "Review queue"], ["PUBLISHED", "Published"], ["CANCELED", "Canceled"], ["REJECTED", "Rejected"], ["DRAFT", "Drafts"], ["", "All"]] as const;

function eventActions(e: EventRow): Action[] {
  const a: Action[] = [];
  if (e.status !== "PUBLISHED") a.push({ key: "publish", label: "Publish", tone: "primary" });
  if (e.status === "PENDING_REVIEW") a.push({ key: "reject", label: "Reject", tone: "danger" });
  if (e.status === "PUBLISHED") a.push({ key: "cancel", label: "Cancel", tone: "danger" });
  a.push(e.visibility === "UNLISTED" ? { key: "unhide", label: "Unhide" } : { key: "hide", label: "Hide" });
  a.push(e.tags.includes("featured") ? { key: "unfeature", label: "Unfeature" } : { key: "feature", label: "Feature" });
  return a;
}

export function AdminEvents({ nightlife = false, query = "" }: { nightlife?: boolean; query?: string }) {
  const [status, setStatus] = useState<(typeof EVENT_STATUS)[number][0]>(query ? "" : nightlife ? "" : "PENDING_REVIEW");
  const [search, setSearch] = useState(query);
  const qs = new URLSearchParams({ ...(status && { status }), ...(search && { q: search }), ...(nightlife && { nightlife: "1" }) });
  const { data, error, loading, reload } = useAdmin<{ rows: EventRow[]; counts: Record<string, number> }>(`admin-v2/events?${qs}`);
  const del = useConfirm(reload);
  return (
    <section aria-label="Events">
      {!nightlife && (
        <Head title="Events" sub="Review submissions, publish or reject, hide, cancel and feature events.">
          <Search value={search} onChange={setSearch} label="Search events" />
        </Head>
      )}
      {nightlife && <><h2>Nightlife events</h2><Search value={search} onChange={setSearch} label="Search nightlife events"/></>}
      <Filter label="Event status" value={status} options={EVENT_STATUS.map(([v, l]) => [v, data?.counts[v] !== undefined ? `${l} (${data.counts[v]})` : l] as const)} onChange={setStatus} />
      <Table search={false} caption="Events" head={["Event", "City", "Starts", "Status", "Source", "Actions"]}>
        {loading || error || !data?.rows.length ? (
          <tr><td className="adm-empty-cell" colSpan={6}>
            {loading ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
              <Empty>No matching events. Try another status or check your imports. <button className="adm-link" onClick={reload}>Refresh</button></Empty>
            )}
          </td></tr>
        ) : data.rows.map((e) => (
            <tr key={e.id}>
              <td>
                <a href={`/events/${e.slug}`}>{e.title}</a>
                <div className="adm-meta">
                  {e.category} · {e._count.rsvps} RSVPs {e.isAdult && <span className="mdp-badge mdp-adult">18+</span>} {e.tags.includes("featured") && <span className="mdp-badge">featured</span>}
                  {e.visibility !== "PUBLIC" && <span className="mdp-badge">{e.visibility.toLowerCase()}</span>}
                </div>
              </td>
              <td>{e.city.name}</td>
              <td data-sort={e.startsAt ?? ""}>{when(e.startsAt)}</td>
              <td><Status value={e.status} /></td>
              <td>{e.sourceKey ?? who(e.createdBy)}</td>
              <td>
                <RowActions base={`admin-v2/events/${e.id}`} actions={eventActions(e)} onDone={reload} />
                <button className="mdp-btn adm-sm adm-danger" onClick={() => del.ask({ title: `Delete "${e.title}" permanently?`, text: "Saved items and source links are removed too. Hide it instead to keep it.", path: `console/events/${e.id}/delete`, danger: true, reason: "required", typeToConfirm: "DELETE", label: "Delete event" })}>Delete</button>
              </td>
            </tr>
          ))}
      </Table>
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
    if (v.status === "PENDING_REVIEW") a.push({ key: "approve", label: "Approve", tone: "primary" }, { key: "reject", label: "Reject", tone: "danger" });
    else if (v.status === "ACTIVE") a.push({ key: "hide", label: "Hide", tone: "danger" });
    else a.push({ key: "restore", label: "Restore", tone: "primary" });
    if (v.claimedBy) a.push({ key: "revoke-claim", label: "Revoke claim", tone: "danger" });
    return a;
  };
  return (
    <section aria-label="Venues">
      {!nightlife ? (
        <Head title="Venues" sub="Review submitted venues, manage claims and hide listings.">
          <Search value={search} onChange={setSearch} label="Search venues" />
        </Head>
      ) : (
        <><h2>Nightlife venues</h2><Search value={search} onChange={setSearch} label="Search nightlife venues"/></>
      )}
      <Filter label="Venue filter" value={filter} options={VENUE_FILTER.map(([v, l]) => [v, data?.counts[v] !== undefined ? `${l} (${data.counts[v]})` : l] as const)} onChange={setFilter} />
      {filter === "CLAIMED" && <p className="mdp-muted">Claims are granted by the venue owner flow; here you can review who holds a claim and revoke it.</p>}
      <Table search={false} caption="Venues" head={["Venue", "City", "Status", "Source / claim", "Actions"]}>
        {loading || error || !data?.rows.length ? (
          <tr><td className="adm-empty-cell" colSpan={5}>
            {loading ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
              <Empty>No matching venues. Try another filter or check your imports. <button className="adm-link" onClick={reload}>Refresh</button></Empty>
            )}
          </td></tr>
        ) : data.rows.map((v) => (
            <tr key={v.id}>
              <td>
                <a href={`/venues/${v.slug}`}>{v.name}</a>
                <div className="adm-meta">
                  {v.category.replace(/_/g, " ").toLowerCase()} {v.adultOnly && <span className="mdp-badge mdp-adult">18+</span>} {v.address}
                </div>
              </td>
              <td>{v.city.name}</td>
              <td><Status value={v.status} /></td>
              <td>{v.claimedBy ? `Claimed by ${who(v.claimedBy)}` : v.sourceKey ?? "User submission"}</td>
              <td><RowActions base={`admin-v2/venues/${v.id}`} actions={actions(v)} onDone={reload} /></td>
            </tr>
          ))}
      </Table>
    </section>
  );
}

export function AdminNightlife() {
  return (
    <>
      <Head title="Nightlife" sub="Clubs, bars and nightlife events. Uses the same review actions as Events and Venues." />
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
              <td><a href={`/organizers/${o.slug}`}>{o.name}</a>{o.website && <div className="adm-meta">{o.website}</div>}</td>
              <td>{o.city?.name ?? "—"}</td>
              <td>{o._count.events}</td>
              <td>{o.owner ? who(o.owner) : o.sourceKey ?? "—"}</td>
              <td><Status value={o.verified ? "VERIFIED" : "UNVERIFIED"} /></td>
              <td>
                <RowActions base={`admin-v2/organizers/${o.id}`} actions={[o.verified ? { key: "unverify", label: "Remove verification", tone: "danger" } : { key: "verify", label: "Verify", tone: "primary" }]} onDone={reload} />
              </td>
            </tr>
          ))}
      </Table>
    </section>
  );
}

