"use client";
// Platform › Integrations › Slack (/mdp): one-time link codes and my linked Slack users (docs/ops/SLACK.md).
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { api } from "@/lib/client";
import { Failure, Head, Loading, Table, useAdmin, when } from "./kit";

type Identity = { id: string; slackUserId: string; slackTeamId: string; slackUsername: string | null; createdAt: string; lastUsedAt: string | null };
type Links = { identities: Identity[]; signingSecret: boolean; bot: boolean };

export function AdminIntegrations() {
  const { data, error, loading, reload } = useAdmin<Links>("slack/link");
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
    try {
      await api("slack/link", { action: "unlink", id });
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <section>
      <Head title="Integrations" sub="Slack (/mdp): the admin console from Slack, alerts with buttons." />
      <Card pad>
        <h2>Slack (/mdp)</h2>
        <p className="mdp-muted">
          Link your Slack user to this ADMIN account, then run <code>/mdp help</code> in the Meet-Date-Party workspace. Codes are single use and expire.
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
        <Table caption="My linked Slack users" head={["Slack user", "Workspace", "Linked", "Last used", ""]}>
          {data?.identities.length ? data.identities.map((i) => (
            <tr key={i.id}>
              <td>{i.slackUsername ? `@${i.slackUsername}` : i.slackUserId}</td>
              <td>{i.slackTeamId || "—"}</td>
              <td>{when(i.createdAt)}</td>
              <td>{when(i.lastUsedAt)}</td>
              <td><Button size="sm" onClick={() => unlink(i.id)}>Unlink</Button></td>
            </tr>
          )) : <tr><td colSpan={5}>No Slack user linked yet.</td></tr>}
        </Table>
      )}
    </section>
  );
}
