"use client";
// Platform › Integrations › Slack (/mdp): one-time link codes and my linked Slack users (docs/ops/SLACK.md).
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { api } from "@/lib/client";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { MessageSquare } from "lucide-react";
import { Empty, Failure, Loading, Monogram, Table, useAdmin, when } from "./kit";

type Identity = { id: string; slackUserId: string; slackTeamId: string; slackUsername: string | null; createdAt: string; lastUsedAt: string | null };
type Links = { identities: Identity[]; signingSecret: boolean; bot: boolean };

export function AdminIntegrations() {
  const { data, error, loading, reload } = useAdmin<Links>("slack/link");
  const confirm=useConfirm();
  const [code, setCode] = useState<{ code: string; expiresAt: string; command: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    setMsg("");
    try {
      setCode(await api("slack/link", { action: "code" }));
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function unlink(id: string) {
    if (!(await confirm({title:"Unlink this Slack user?",confirmLabel:"Unlink"}))) return;
    try {
      await api("slack/link", { action: "unlink", id });
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <section>

      <Card pad className="adm-overview-card adm-accent-purple">
        <div className="adm-card-head">
          <div className="adm-card-head__title">
            <span className="adm-card-tile" aria-hidden="true"><MessageSquare size={18} /></span>
            <h2>Slack (/mdp)</h2>
          </div>
        </div>
        <p className="mdp-muted">
          Link your Slack user to manage MDP and receive alerts from Slack, then run <code>/mdp help</code> in the Meet-Date-Party workspace. Codes are single use and expire.
        </p>
        {data && (
          <p className="mdp-muted">
            Bot token: {data.bot ? "set" : "missing"} · Signing secret: {data.signingSecret ? "set" : "missing (every /mdp request is refused)"}
          </p>
        )}
        <Button variant="primary" onClick={generate} disabled={busy}>Generate link code</Button>
        {code && (
          <p role="status">
            In Slack run <code>{code.command}</code> (valid until {when(code.expiresAt)}).
          </p>
        )}
        {msg && <p role="alert">{msg}</p>}
      </Card>
      {loading && !data ? <Loading /> : error ? <Failure error={error} retry={reload} /> : (
        <Table caption="My linked Slack users" head={["Slack user", "Workspace", "Linked", "Last used", "Actions"]}>
          {data?.identities.length ? data.identities.map((i) => (
            <tr key={i.id}>
              <td><span className="adm-identity"><Monogram label={i.slackUsername ?? i.slackUserId} /><span>{i.slackUsername ? `@${i.slackUsername}` : i.slackUserId}</span></span></td>
              <td>{i.slackTeamId || "—"}</td>
              <td data-sort={i.createdAt ?? ""}>{when(i.createdAt)}</td>
              <td data-sort={i.lastUsedAt ?? ""}>{when(i.lastUsedAt)}</td>
              <td><Button size="sm" onClick={() => unlink(i.id)}>Unlink</Button></td>
            </tr>
          )) : <tr><td colSpan={5} className="adm-empty-cell"><Empty title="No Slack user linked yet" /></td></tr>}
        </Table>
      )}
    </section>
  );
}
