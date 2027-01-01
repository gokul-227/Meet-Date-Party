"use client";
// Dating moderation inside the staff console. The data lives in the dating service (its own database); staff act with
// their normal staff account, and every decision is written to the main audit log too.
import { useState } from "react";
import { ImageOff } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Empty, Failure, Head, Kpi, Loading, Monogram, Search, Status, Table, Toolbar, useAdmin, useConfirm, usePerms, when, words } from "./kit";

type Member = { id: string; email: string; status: string; role: string; created_at: string; name: string };
type Report = { id: string; target_id: string | null; target_name: string | null; target_status: string | null; reporter_name: string | null; reason: string; category: string | null; status: string; created_at: string };
type Photo = { result?: string; scores?: number[]; moderation_status: string; id: string; user_id: string; name: string };
type Verification = { id: string; photo_id: string | null; name: string; created_at: string };
type Held = { id: string; sender_id: string; sender_name: string | null; body: string; terms: string[]; created_at: string };
type Overview = {
  users: Member[]; reports: Report[]; pendingPhotos: Photo[]; hasMorePhotos: boolean; pendingVerifications: Verification[]; heldMessages?: Held[];
  stats: { users: number; matches: number; messages: number; reports: number };
};
const API = "dating/v1/admin/";
/** Photos shown before "Show more", so the page stays short enough to reach the member list. */
const PHOTOS_SHOWN = 24;
const photo = (id: string) => `/api/dating/v1/media/${id}`;
/** Accounts linked to a main account carry a generated address that tells staff nothing. */
const realEmail = (email: string) => (email.endsWith("@identity.meet-date-party.local") ? null : email);

export function AdminDatingSafety() {
  const [search, setSearch] = useState("");
  const [result, filter] = useState("pending");
  const [offset, setOffset] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [missing, setMissing] = useState<Set<string>>(() => new Set());
  const page = (n: number) => { setOffset(n); setShowAll(false); };
  const { data, error, loading, reload } = useAdmin<Overview>(`${API}overview?result=${result}&offset=${offset}&search=${encodeURIComponent(search)}`);
  const { ask, dialog } = useConfirm(reload);
  const perms = usePerms();
  const canAct = perms.can("reports.manage");
  const suspend = (id: string, name: string, active: boolean) =>
    ask({
      title: active ? `Suspend ${name} from dating?` : `Restore ${name} in dating?`,
      consequences: active
        ? ["Their dating profile is hidden and they can no longer open dating.", "Their Meet-Date-Party account keeps working."]
        : ["Their dating profile can be seen again."],
      path: `${API}users/${id}/status`,
      body: { status: active ? "suspended" : "active" },
      danger: active,
      reason: "required",
      label: active ? "Suspend" : "Restore",
    });
  return (
    <section>
      <Head title="Dating safety" sub="Reports, photos and verification requests from dating." accent="purple" />
      {error ? (
        <Failure error={error} retry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <div className="adm-kpi-grid">
            <Kpi accent="red" label="Open reports" value={data.stats.reports} tone={data.stats.reports ? "warn" : "ok"} />
            <Kpi accent="blue" label="Dating members" value={data.stats.users.toLocaleString("en-GB")} />
            <Kpi accent="pink" label="Active matches" value={data.stats.matches.toLocaleString("en-GB")} />
            <Kpi accent="purple" label="Messages sent" value={data.stats.messages.toLocaleString("en-GB")} />
          </div>
          <nav className="adm-jump" aria-label="On this page">
            <a href="#dating-reports">Reports ({data.reports.filter((r) => r.status === "open").length} open)</a>
            <a href="#dating-held">Messages on hold ({data.heldMessages?.length ?? 0})</a>
            <a href="#dating-verify">Verification ({data.pendingVerifications.length})</a>
            <a href="#dating-photos">Photo review</a>
            <a href="#dating-members">Dating members</a>
          </nav>
          <h2 className="adm-h2" id="dating-reports">Reports</h2>
          <Table caption="Dating reports" filterBy="Status" head={["Reported member", "Reason", "Reported by", "Received", "Status", "Actions"]}>
            {!data.reports.length ? (
              <tr><td colSpan={6} className="adm-empty-cell"><Empty title="No dating reports">Reports made in dating profiles and chats show up here.</Empty></td></tr>
            ) : data.reports.map((r) => (
              <tr key={r.id}>
                <td><span className="adm-identity"><Monogram label={r.target_name ?? "?"} /><strong>{r.target_name ?? "Deleted profile"}</strong></span></td>
                <td className="adm-wrap">{r.category ? `${words(r.category)}: ` : ""}{r.reason}</td>
                <td>{r.reporter_name ?? "Deleted profile"}</td>
                <td data-sort={r.created_at}>{when(r.created_at)}</td>
                <td><Status value={r.status} /></td>
                <td>
                  {r.status !== "open" ? "Decided" : !canAct ? "Needs a moderator" : (
                    <div className="adm-actions">
                      <Button size="sm" variant="primary" onClick={() => ask({ title: "Mark this report as reviewed?", text: "Use this when you have dealt with it.", path: `${API}reports/${r.id}`, method: "PATCH", body: { status: "reviewed" }, reason: "none", label: "Mark reviewed" })}>Mark reviewed</Button>
                      <Button size="sm" onClick={() => ask({ title: "Dismiss this report?", text: "Use this when nothing is wrong.", path: `${API}reports/${r.id}`, method: "PATCH", body: { status: "dismissed" }, reason: "none", label: "Dismiss" })}>Dismiss</Button>
                      {r.target_id && r.target_status === "active" && <Button size="sm" className="adm-danger" onClick={() => suspend(r.target_id!, r.target_name ?? "this member", true)}>Suspend</Button>}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          <Card pad className="adm-overview-card adm-accent-red">
            <h2 id="dating-held">First messages on hold</h2>
            <p className="mdp-muted">Opening messages with blocked words that the sender chose to send anyway. Nothing is delivered until you release it.</p>
            {data.heldMessages?.length ? (
              <ul className="adm-held">
                {data.heldMessages.map((h) => (
                  <li key={h.id}>
                    <strong>{h.sender_name ?? "Deleted profile"}</strong>
                    <small className="mdp-muted">{when(h.created_at)} · matched words: {h.terms.join(", ")}</small>
                    <p className="adm-wrap">{h.body}</p>
                    {canAct ? (
                      <span className="adm-actions">
                        <Button size="sm" variant="primary" onClick={() => ask({ title: "Release this message?", text: "It is delivered now, if the match is still open.", path: `${API}held-messages/${h.id}`, method: "PATCH", body: { status: "released" }, reason: "none", label: "Release" })}>Release</Button>
                        <Button size="sm" onClick={() => ask({ title: "Discard this message?", text: "It is never delivered. The sender is not told.", path: `${API}held-messages/${h.id}`, method: "PATCH", body: { status: "discarded" }, danger: true, reason: "none", label: "Discard" })}>Discard</Button>
                      </span>
                    ) : <small className="mdp-muted">Needs a moderator</small>}
                  </li>
                ))}
              </ul>
            ) : <p className="mdp-muted">No messages are on hold.</p>}
          </Card>
          <div className="adm-stack">
            <Card pad className="adm-overview-card adm-accent-teal">
              <h2 id="dating-verify">Verification requests</h2>
              {data.pendingVerifications.length ? (
                <ul className="adm-photos">
                  {data.pendingVerifications.map((v) => (
                    <li key={v.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- private photo behind the staff session */}
                      {v.photo_id && <img src={photo(v.photo_id)} alt={`Verification photo of ${v.name}`} loading="lazy" />}
                      <strong>{v.name}</strong>
                      <small className="mdp-muted">{when(v.created_at)}</small>
                      {canAct && (
                        <span className="adm-actions">
                          <Button size="sm" variant="primary" onClick={() => ask({ title: `Verify ${v.name}?`, text: "Their profile gets the verified badge.", path: `${API}verifications/${v.id}`, method: "PATCH", body: { status: "verified" }, label: "Verify" })}>Verify</Button>
                          <Button size="sm" onClick={() => ask({ title: `Reject ${v.name}’s request?`, text: "They are told and can try again.", path: `${API}verifications/${v.id}`, method: "PATCH", body: { status: "rejected" }, danger: true, label: "Reject" })}>Reject</Button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="mdp-muted">No requests are waiting. Members ask for verification on the dating safety page.</p>}
            </Card>
            <Card pad className="adm-overview-card adm-accent-orange">
              <h2 id="dating-photos">Photo review</h2>
              <p className="mdp-muted">Start with Awaiting staff. Other filters include past decisions.</p>
              <label>Photo decisions <select value={result} onChange={e=>{filter(e.target.value);page(0)}}>
                <option value="pending">Awaiting staff</option><option value="forbidden">Priority</option>
                <option value="doubtful">Doubtful</option><option value="safe">Safe</option>
              </select></label>
              {loading ? <p role="status">Loading photos…</p> : (
                <>
                  {data.pendingPhotos.length > 0 && (
                    <p role="status">Photos {offset + 1}–{offset + data.pendingPhotos.length}</p>
                  )}
                  {offset>0 && <Button onClick={()=>page(offset-50)}>Previous</Button>}
                  {data.hasMorePhotos && <Button onClick={()=>page(offset+50)}>Next</Button>}
                  {data.pendingPhotos.length ? (
                    <>
                    <ul className="adm-photos">
                      {data.pendingPhotos.slice(0, showAll ? undefined : PHOTOS_SHOWN).map((p) => (
                        <li key={p.id}>
                          <ReviewPhoto src={photo(p.id)} name={p.name} onMissing={() => setMissing((m) => new Set(m).add(p.id))} />
                          <strong>{p.name}</strong>
                          <small>{words(p.moderation_status)} · {p.result === "forbidden" ? "Priority" : words(p.result ?? "unchecked")}
                            {p.scores?.length === 4 && <> · Harmless {Math.round((p.scores[0]+p.scores[2])*100)}% · Explicit {Math.round(Math.max(p.scores[1],p.scores[3])*100)}%</>}
                          </small>
                          {canAct && (
                            <span className="adm-actions">
                              <Button size="sm" variant="primary" aria-label={`Approve ${p.name}’s photo`} disabled={missing.has(p.id)} onClick={() => ask({ title: `Approve ${p.name}’s photo?`, text: "This clears the photo for display on their dating profile.", path: `${API}photos/${p.id}`, method: "PATCH", body: { status: "approved" }, label: "Approve" })}>Approve</Button>
                              <Button size="sm" aria-label={`Reject ${p.name}’s photo`} onClick={() => ask({ title: `Reject ${p.name}’s photo?`, text: "Other members will not see it.", path: `${API}photos/${p.id}`, method: "PATCH", body: { status: "rejected" }, danger: true, label: "Reject" })}>Reject</Button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  {!showAll && data.pendingPhotos.length > PHOTOS_SHOWN && (
                    <Button onClick={() => setShowAll(true)}>Show the other {data.pendingPhotos.length - PHOTOS_SHOWN} photos on this page</Button>
                  )}
                    </>
                  ) : <p className="mdp-muted" role="status">
                    {offset > 0 ? "No more photos. Choose Previous to go back."
                      : result === "pending" ? "No photos are waiting."
                      : "No photos match this filter. Choose Awaiting staff to check the queue."}
                  </p>}
                </>
              )}
            </Card>
          </div>
        </>
      )}
      {!error && (
        <>
          <h2 className="adm-h2" id="dating-members">Dating members</h2>
          <Toolbar><Search value={search} onChange={setSearch} label="Search dating members by name" /></Toolbar>
          <Table search={false} caption="Dating members" head={["Member", "Joined dating", "Status", "Actions"]}>
            {loading || !data?.users.length ? (
              <tr><td colSpan={4} className="adm-empty-cell">{loading ? <Loading /> : <Empty title="No dating members found">{search ? "Try another name." : "Members appear here once they set up a dating profile."}</Empty>}</td></tr>
            ) : data.users.map((u) => (
              <tr key={u.id}>
                <td><span className="adm-identity"><Monogram label={u.name} /><span><strong>{u.name}</strong>{realEmail(u.email) && <><br /><span className="mdp-muted">{realEmail(u.email)}</span></>}</span></span></td>
                <td data-sort={u.created_at}>{when(u.created_at)}</td>
                <td><Status value={u.status} /></td>
                <td>{u.role === "admin" ? "Staff" : u.status === "deleted" || !canAct ? "—" : <Button size="sm" onClick={() => suspend(u.id, u.name, u.status === "active")}>{u.status === "active" ? "Suspend" : "Restore"}</Button>}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
      {dialog}
    </section>
  );
}

/** A photo under review; when the file cannot load, say so plainly instead of showing the browser's broken image. */
export function ReviewPhoto({ src, name, failed = false, onMissing }: { src: string; name: string; failed?: boolean; onMissing?: () => void }) {
  const [broken, setBroken] = useState(failed);
  if (broken) {
    return (
      <span className="adm-photo-missing" role="img" aria-label={`Photo added by ${name} could not be loaded`}>
        <ImageOff size={22} aria-hidden="true" />
        <span aria-hidden="true">Photo could not load. Approve returns once it shows; refresh, or reject it.</span>
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- private photo behind the staff session
  return <img src={src} alt={`Photo added by ${name}`} loading="lazy" onError={() => { setBroken(true); onMissing?.(); }} />;
}
