"use client";
// "From around the web" (docs/ops/WEB_POSTS.md): feeds with their licence and last read, the stored posts (hide or show
// again, open reports) and the block list. API: console/web-feeds, console/web-posts, console/web-blocks.
import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { adminPost, Can, Failure, Filter, Head, ListBody, Loading, Search, Select, Status, Table, Toolbar, useAdmin, useConfirm, useList, when } from "./kit";

type Feed = {
  id: string; key: string; kind: string; name: string; url: string; homepage: string; license: string; licenseUrl: string; attribution: string;
  termsUrl: string; termsCheckedAt: string | null; enabled: boolean; intervalMinutes: number; maxItems: number; lastFetchedAt: string | null;
  nextFetchAt: string | null; lastStatus: string; lastError: string; failures: number; posts: number;
};
type Post = {
  id: string; title: string; excerpt: string; author: string; authorUrl: string; url: string; publishedAt: string; topics: string[];
  cityIds: string[]; hidden: boolean; hiddenReason: string; openReports: number; feed: { name: string };
};
type Block = { id: string; kind: string; value: string; note: string; createdAt: string };

const KIND: Record<string, string> = { MASTODON_TAG: "Mastodon hashtag", LEMMY: "Lemmy community", RSS: "RSS / Atom" };
const BLOCK_KIND: Record<string, string> = { DOMAIN: "Web address", AUTHOR: "Author", WORD: "Word" };

export function AdminWebPosts() {
  const [tab, setTab] = useState<"feeds" | "posts" | "blocks">("feeds");
  return (
    <section>
      <Head title="From around the web" sub="Public posts from outside sources about going out. Shown with a “From <source>” label and a link to the original, never as member posts. Kept 30 days; pages showing them are not indexed." />
      <Filter label="Part" value={tab} onChange={setTab} options={[["feeds", "Feeds"], ["posts", "Posts"], ["blocks", "Block list"]]} />
      {tab === "feeds" && <Feeds />}
      {tab === "posts" && <Posts />}
      {tab === "blocks" && <Blocks />}
    </section>
  );
}

function Feeds() {
  const { data, error, loading, reload } = useAdmin<{ rows: Feed[]; off: boolean }>("console/web-feeds");
  const { ask, dialog } = useConfirm(reload);
  if (loading && !data) return <Loading />;
  if (error) return <Failure error={error} retry={reload} />;
  const rows = data?.rows ?? [];
  return (
    <>
      {data?.off && <p className="mdp-muted" role="status">The importer is switched off on this server (WEB_POSTS=off). Stored posts stay visible until they are 30 days old.</p>}
      <p className="mdp-muted">New feeds are added by code review only, after their terms were read (docs/ops/WEB_POSTS.md). The worker reads at most six due feeds every 15 minutes, one at a time.</p>
      <Table caption="Feeds" head={["Feed", "Licence and credit", "Last read", "Posts", "State", "Actions"]}>
        {rows.length === 0 ? (
          <tr><td colSpan={6} className="adm-empty-cell">No feeds yet. The worker adds the starting feeds on its first run.</td></tr>
        ) : rows.map((f) => (
          <tr key={f.id}>
            <td><a href={f.homepage || f.url} target="_blank" rel="noreferrer noopener"><strong>{f.name}</strong></a><br /><span className="mdp-muted">{KIND[f.kind] ?? f.kind} · every {Math.round(f.intervalMinutes / 60 * 10) / 10} h · up to {f.maxItems}</span></td>
            <td>{f.licenseUrl ? <a href={f.licenseUrl} target="_blank" rel="noreferrer noopener">{f.license}</a> : f.license}<br /><span className="mdp-muted">{f.attribution}{f.termsUrl && <> · <a href={f.termsUrl} target="_blank" rel="noreferrer noopener">terms</a>{f.termsCheckedAt ? ` read ${when(f.termsCheckedAt)}` : ""}</>}</span></td>
            <td data-sort={f.lastFetchedAt ?? ""}><Status value={f.lastStatus} /> {when(f.lastFetchedAt)}{f.lastError && <div className="mdp-muted adm-clip">{f.lastError}</div>}{f.failures > 0 && <div className="mdp-muted">{f.failures} failure{f.failures === 1 ? "" : "s"} in a row</div>}</td>
            <td>{f.posts}</td>
            <td><Status value={f.enabled ? "ON" : "OFF"} /></td>
            <td className="adm-actions">
              <Can p="data.manage">
                {f.enabled ? (
                  <>
                    <Button size="sm" onClick={() => ask({ title: `Refresh ${f.name} soon?`, text: "The worker reads it within 15 minutes.", path: `console/web-feeds/${f.id}/refresh`, reason: "none", label: "Refresh soon" })}>Refresh soon</Button>
                    <Button size="sm" onClick={() => ask({ title: `Switch off ${f.name}?`, text: "Its posts disappear from the site right away and nothing new is read.", path: `console/web-feeds/${f.id}/disable`, danger: true, reason: "required", label: "Switch off" })}>Switch off</Button>
                  </>
                ) : (
                  <Button size="sm" variant="primary" onClick={() => ask({ title: `Switch on ${f.name}?`, text: "Check that the source's terms still allow this before you switch it on.", path: `console/web-feeds/${f.id}/enable`, reason: "required", label: "Switch on" })}>Switch on</Button>
                )}
              </Can>
            </td>
          </tr>
        ))}
      </Table>
      {dialog}
    </>
  );
}

function Posts() {
  const list = useList<Post>("console/web-posts", { status: "" });
  const { ask, dialog } = useConfirm(list.reload);
  return (
    <>
      <Toolbar>
        <Search label="Search posts" value={list.params.q ?? ""} onChange={(v) => list.set("q", v)} />
        <Select label="State" value={list.params.status ?? ""} onChange={(v) => list.set("status", v)} options={[["", "All"], ["visible", "Shown"], ["hidden", "Hidden"]]} />
      </Toolbar>
      <ListBody state={list} caption="Posts from the web" cols={["Post", "Source and author", "Topics", "Published", "State", "Actions"]} empty="No posts from the web."
        row={(p) => (
          <tr key={p.id}>
            <td className="adm-clip"><a href={p.url} target="_blank" rel="noreferrer noopener nofollow"><strong>{p.title}</strong></a>{p.excerpt && <div className="mdp-muted">{p.excerpt}</div>}</td>
            <td>{p.feed.name}<br /><span className="mdp-muted">{p.author || "—"}</span></td>
            <td>{p.topics.join(", ") || "—"}{p.cityIds.length > 0 && <div className="mdp-muted">{p.cityIds.length} cit{p.cityIds.length === 1 ? "y" : "ies"}</div>}</td>
            <td data-sort={p.publishedAt}>{when(p.publishedAt)}</td>
            <td><Status value={p.hidden ? "HIDDEN" : "SHOWN"} />{p.hiddenReason && <div className="mdp-muted">{p.hiddenReason}</div>}{p.openReports > 0 && <div className="mdp-muted">{p.openReports} open report{p.openReports === 1 ? "" : "s"}</div>}</td>
            <td className="adm-actions">
              <Can p="content.moderate">
                {p.hidden
                  ? <Button size="sm" onClick={() => ask({ title: "Show this post again?", path: `console/web-posts/${p.id}/show`, reason: "optional", label: "Show" })}>Show</Button>
                  : <Button size="sm" onClick={() => ask({ title: "Hide this post?", text: "It stays hidden even when the source lists it again.", path: `console/web-posts/${p.id}/hide`, danger: true, reason: "required", label: "Hide" })}>Hide</Button>}
              </Can>
            </td>
          </tr>
        )} />
      {dialog}
    </>
  );
}

function Blocks() {
  const { data, error, loading, reload } = useAdmin<{ rows: Block[] }>("console/web-blocks");
  const { ask, dialog } = useConfirm(reload);
  const [kind, setKind] = useState("DOMAIN");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const r = await adminPost<{ removed: number; duplicate: boolean }>("console/web-blocks/add", { kind, value, note });
      setMsg(r.duplicate ? "Already on the list." : `Added. ${r.removed} stored post${r.removed === 1 ? "" : "s"} removed.`);
      setValue("");
      setNote("");
      reload();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Can p="content.moderate">
        <form className="adm-toolbar" onSubmit={add} aria-label="Add to the block list">
          <Select label="What to block" value={kind} onChange={setKind} options={[["DOMAIN", "Web address (subdomains too)"], ["AUTHOR", "Author (profile link or exact name)"], ["WORD", "Word"]]} />
          <Input label="Value" value={value} onChange={(e) => setValue(e.target.value)} placeholder={kind === "DOMAIN" ? "example.com" : kind === "AUTHOR" ? "https://server.social/@name" : "word"} required minLength={2} maxLength={300} />
          <Input label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          <Button type="submit" variant="primary" disabled={busy || value.trim().length < 2}>Block</Button>
        </form>
      </Can>
      {msg && <p role="status" className="mdp-muted">{msg}</p>}
      <p className="mdp-muted">Words in Configuration → blocked terms apply here too.</p>
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
        <Table caption="Block list" head={["Kind", "Value", "Note", "Added", "Actions"]}>
          {(data?.rows ?? []).length === 0 ? (
            <tr><td colSpan={5} className="adm-empty-cell">Nothing blocked yet.</td></tr>
          ) : (data?.rows ?? []).map((b) => (
            <tr key={b.id}>
              <td>{BLOCK_KIND[b.kind] ?? b.kind}</td><td><code>{b.value}</code></td><td>{b.note || "—"}</td><td data-sort={b.createdAt}>{when(b.createdAt)}</td>
              <td><Can p="content.moderate"><Button size="sm" onClick={() => ask({ title: "Remove from the block list?", text: "Posts it removed come back only if the source still lists them.", path: `console/web-blocks/${b.id}/remove`, danger: true, reason: "optional", label: "Remove" })}>Remove</Button></Can></td>
            </tr>
          ))}
        </Table>
      )}
      {dialog}
    </>
  );
}
