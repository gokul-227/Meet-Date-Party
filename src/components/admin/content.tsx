"use client";
// Trust & content: creator approvals, blocks, posts, comments, outings, communities, event delete.
import { Button } from "@/components/ui";
import Link from "next/link";
import { Can, Head, ListBody, Monogram, Search, Select, Status, Toolbar, useConfirm, useList, when, UserIdentity, type UserCard } from "./kit";

type Creator = { id: string; verification: string; verificationNote: string; category: string; bio: string; updatedAt: string; user: { id: string; username: string; name: string; email: string } };
export function AdminCreators() {
  const list = useList<Creator>("console/creators", { status: "PENDING" });
  const { ask, dialog } = useConfirm(list.reload);
  return (
    <section>
      <Head title="Creator approvals" sub={<>Creators are approved automatically after the 18+ check unless “Approve creators by hand” is on in <Link className="adm-link" href="/admin/config">Configuration</Link>. Rejecting a creator stops them posting.</>} />
      <Toolbar>
        <Search label="Search creators" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        <Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["PENDING", "Pending"], ["APPROVED", "Approved"], ["REJECTED", "Rejected"], ["NOT_SUBMITTED", "Not submitted"], ["", "All"]]} />
      </Toolbar>
      <ListBody state={list} caption="Creators" cols={["Creator", "Category", "Bio", "Status", "Updated", "Actions"]} empty={list.params.status === "PENDING" ? "No creators are waiting for approval." : "No creators with this status."}
        row={(c) => (
          <tr key={c.id}>
            <td><span className="adm-identity"><Monogram label={c.user.name || c.user.username} /><span><strong>{c.user.name}</strong><br /><span className="mdp-muted">@{c.user.username} · {c.user.email}</span></span></span></td>
            <td>{c.category}</td><td><div className="adm-clip">{c.bio || "—"}</div></td><td><Status value={c.verification} />{c.verificationNote && <div className="mdp-muted">{c.verificationNote}</div>}</td><td data-sort={c.updatedAt ?? ""}>{when(c.updatedAt)}</td>
            <td className="adm-actions">
              {c.verification !== "APPROVED" && <Can p="content.moderate"><Button size="sm" variant="primary" onClick={() => ask({ title: `Approve @${c.user.username}?`, text: "They can post right away and are notified.", path: `console/creators/${c.user.id}/approve`, label: "Approve" })}>Approve</Button></Can>}
              {c.verification !== "REJECTED" && <Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: `Reject @${c.user.username}?`, text: "The reason is sent to the creator.", path: `console/creators/${c.user.id}/reject`, danger: true, reason: "required", label: "Reject" })}>Reject</Button></Can>}
            </td>
          </tr>
        )} />
      {dialog}
    </section>
  );
}

type Block = { id: string; createdAt: string; blocker: UserCard; blocked: UserCard };
export function AdminBlocks() {
  const list = useList<Block>("console/blocks");
  const { ask, dialog } = useConfirm(list.reload);
  return (
    <section>
      <Head title="Blocks" sub="Member-to-member blocks. Remove one only when it was made in error or by abuse." />
      <Toolbar><Search label="Search by username" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} /></Toolbar>
      <ListBody state={list} caption="Blocks" cols={["Blocker", "Blocked", "Since", "Actions"]} empty="No blocks."
        row={(b) => (
          <tr key={b.id}><td><UserIdentity user={b.blocker} /></td><td><UserIdentity user={b.blocked} /></td><td data-sort={b.createdAt ?? ""}>{when(b.createdAt)}</td>
            <td><Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: "Remove this block?", path: `console/blocks/${b.id}/remove`, danger: true, reason: "required", label: "Remove block" })}>Remove</Button></Can></td></tr>
        )} />
      {dialog}
    </section>
  );
}

type Post = { id: string; body: string; visibility: string; removed: boolean; createdAt: string; author: UserCard; community: { name: string } | null; _count: { comments: number; likes: number; reports: number } };
export function AdminPosts({ query = "" }: { query?: string }) {
  const list = useList<Post>("console/posts", { q: query });
  const { ask, dialog } = useConfirm(list.reload);
  return (
    <section>
      <Head title="Posts" sub="Feed, creator and community posts." />
      <Toolbar>
        <Search label="Search posts" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        <Select label="State" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "All"], ["live", "Live"], ["removed", "Removed"]]} />
      </Toolbar>
      <ListBody state={list} caption="Posts" cols={["Post", "Author", "Where", "Engagement", "Posted", "State", "Actions"]} empty="No posts."
        row={(p) => (
          <tr key={p.id}>
            <td><div className="adm-clip">{p.body || <span className="mdp-muted">(media only)</span>}</div></td><td><UserIdentity user={p.author} /></td><td>{p.community?.name ?? p.visibility.toLowerCase()}</td>
            <td>{p._count.likes} likes · {p._count.comments} comments{p._count.reports ? ` · ${p._count.reports} report${p._count.reports === 1 ? "" : "s"}` : ""}</td><td data-sort={p.createdAt ?? ""}>{when(p.createdAt)}</td>
            <td><Status value={p.removed ? "REMOVED" : "LIVE"} /></td>
            <td>{p.removed
              ? <Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: "Restore this post?", path: `console/posts/${p.id}/restore` })}>Restore</Button></Can>
              : <Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: "Remove this post?", path: `console/posts/${p.id}/remove`, danger: true, reason: "required", label: "Remove" })}>Remove</Button></Can>}</td>
          </tr>
        )} />
      {dialog}
    </section>
  );
}

type Comment = { id: string; body: string; postId: string; createdAt: string; author: UserCard; post?: { body: string; author: { username: string } | null } | null };
export function AdminComments() {
  const list = useList<Comment>("console/comments");
  const { ask, dialog } = useConfirm(list.reload);
  return (
    <section>
      <Head title="Comments" sub="Newest first. Deleting a comment cannot be undone." />
      <Toolbar><Search label="Search comments" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} /></Toolbar>
      <ListBody state={list} caption="Comments" cols={["Comment", "Author", "Post", "Posted", "Actions"]} empty="No comments."
        row={(c) => (
          <tr key={c.id}><td><div className="adm-clip">{c.body}</div></td><td><UserIdentity user={c.author} /></td><td><div className="adm-clip">{c.post ? <>{c.post.body || "(media only)"}{c.post.author && <span className="mdp-muted"> · by @{c.post.author.username}</span>}</> : "Post no longer available"}</div></td><td data-sort={c.createdAt ?? ""}>{when(c.createdAt)}</td>
            <td><Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: "Delete this comment?", text: "Comments are deleted permanently.", path: `console/comments/${c.id}/delete`, danger: true, reason: "required", label: "Delete" })}>Delete</Button></Can></td></tr>
        )} />
      {dialog}
    </section>
  );
}

type Outing = { id: string; title: string; kind: string; status: string; startsAt: string; maxSize: number; host: UserCard; city: { name: string }; _count: { members: number } };
export function AdminOutings() {
  const list = useList<Outing>("console/outings");
  const { ask, dialog } = useConfirm(list.reload);
  return (
    <section>
      <Head title="Outings" sub="Go-together plans and group outings." />
      <Toolbar>
        <Search label="Search outings" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        <Select label="Status" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "All"], ["OPEN", "Open"], ["FULL", "Full"], ["CLOSED", "Closed"], ["CANCELED", "Canceled"]]} />
      </Toolbar>
      <ListBody state={list} caption="Outings" cols={["Outing", "Host", "City", "When", "Members", "Status", "Actions"]} empty="No outings."
        row={(o) => (
          <tr key={o.id}><td><span className="adm-identity"><Monogram label={o.title} shape="square" /><span><strong>{o.title}</strong><br /><span className="mdp-muted">{o.kind.replace(/_/g, " ").toLowerCase()}</span></span></span></td><td><UserIdentity user={o.host} /></td><td>{o.city.name}</td><td data-sort={o.startsAt ?? ""}>{when(o.startsAt)}</td>
            <td>{o._count.members}/{o.maxSize}</td><td><Status value={o.status} /></td>
            <td>{o.status !== "CANCELED" && <Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: `Cancel "${o.title}"?`, path: `console/outings/${o.id}/cancel`, danger: true, reason: "required", label: "Cancel outing" })}>Cancel</Button></Can>}</td></tr>
        )} />
      {dialog}
    </section>
  );
}

type Community = { id: string; slug: string; name: string; category: string; memberCount: number; removed: boolean; official: boolean; featured: boolean; owner: UserCard; city: { name: string } | null };
export function AdminCommunitiesV3() {
  const list = useList<Community>("console/communities");
  const { ask, dialog } = useConfirm(list.reload);
  const base = (c: Community) => `console/communities/${c.id}`;
  return (
    <section>
      <Head title="Communities" sub="Official, featured and hidden communities." />
      <Toolbar>
        <Search label="Search communities" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        <Select label="State" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "All"], ["live", "Live"], ["hidden", "Hidden"]]} />
      </Toolbar>
      <ListBody state={list} caption="Communities" cols={["Community", "Owner", "City", "Members", "Badges", "Actions"]} empty="No communities."
        row={(c) => (
          <tr key={c.id}>
            <td><span className="adm-identity"><Monogram label={c.name} shape="square" /><span><a href={`/communities/${c.slug}`} target="_blank" rel="noreferrer"><strong>{c.name}</strong></a><br /><span className="mdp-muted">{c.category}</span></span></span></td>
            <td><UserIdentity user={c.owner} /></td><td>{c.city?.name ?? "—"}</td><td>{c.memberCount}</td>
            <td>{c.official && <Status value="OFFICIAL" />} {c.featured && <Status value="FEATURED" />} {c.removed && <Status value="HIDDEN" />}</td>
            <td className="adm-actions">
              <Can p="listings.manage"><Button size="sm" onClick={() => ask({ title: c.featured ? "Unfeature?" : "Feature this community?", path: `${base(c)}/${c.featured ? "unfeature" : "feature"}` })}>{c.featured ? "Unfeature" : "Feature"}</Button></Can>
              {!c.official && <Can p="listings.manage"><Button size="sm" onClick={() => ask({ title: "Make official?", text: "Transfers ownership to the official account. The previous owner is kept in the audit log.", path: `${base(c)}/official`, reason: "required", label: "Make official" })}>Make official</Button></Can>}
              {c.removed
                ? <Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: "Unhide?", path: `${base(c)}/unhide` })}>Unhide</Button></Can>
                : <Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: `Hide "${c.name}"?`, path: `${base(c)}/hide`, danger: true, reason: "required", label: "Hide" })}>Hide</Button></Can>}
            </td>
          </tr>
        )} />
      {dialog}
    </section>
  );
}
