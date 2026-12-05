import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMMANDS, parse, tokenize, helpText } from "@/lib/slack-commands";
import { confirmToken, readConfirmToken, sign, verify } from "@/lib/slack-security";
import { alertButtons, button } from "@/lib/slack";
import { confirmPrompt } from "@/lib/slack-service";

const doc = readFileSync(path.join(import.meta.dirname, "../docs/ops/SLACK.md"), "utf8");

beforeEach(() => vi.stubEnv("SLACK_SIGNING_SECRET", "test-signing-secret"));
afterEach(() => vi.unstubAllEnvs());

describe("/mdp command reference", () => {
  it("documents every command, its confirm flag and aliases in docs/ops/SLACK.md", () => {
    const missing: string[] = [];
    for (const c of COMMANDS) {
      const row = doc.split("\n").find((l) => l.startsWith(`| \`/mdp ${c.name}`) && (l.charAt(`| \`/mdp ${c.name}`.length) === " " || l.charAt(`| \`/mdp ${c.name}`.length) === "`"));
      if (!row) {
        missing.push(c.name);
        continue;
      }
      const cells = row.split(/(?<!\\)\|/).map((s) => s.trim());
      expect(cells[3], `confirm flag of ${c.name}`).toBe(c.confirm ? "yes" : "");
      for (const a of c.aliases) expect(row, `alias ${a} of ${c.name}`).toContain(`\`${a}\``);
    }
    expect(missing).toEqual([]);
  });

  it("covers the RAP-parity modules", () => {
    const names = new Set(COMMANDS.map((c) => c.name));
    for (const n of ["status", "stats", "kpis", "deploy status", "users find", "users suspend", "users role", "users delete", "reports queue", "reports resolve",
      "events hide", "events delete", "venues hide", "communities hide", "sources run", "sources pause", "sources resume", "imports runs", "imports failures",
      "jobs status", "jobs run", "billing plans", "billing subs", "billing revenue", "billing refund", "flags list", "flags set", "announce create", "seo", "usage", "audit", "security"])
      expect(names.has(n), n).toBe(true);
  });

  it("marks destructive and monetary commands confirm, as in RAP", () => {
    const confirm = new Set(COMMANDS.filter((c) => c.confirm).map((c) => c.name));
    for (const n of ["users suspend", "users signout", "users role", "users delete", "reports resolve", "events delete", "billing refund", "flags set", "announce create"])
      expect(confirm.has(n), n).toBe(true);
    for (const n of ["users unsuspend", "status", "sources run", "sources pause", "jobs run"]) expect(confirm.has(n), n).toBe(false);
  });
});

describe("parsing", () => {
  it("matches two-word commands before one-word ones, and aliases", () => {
    expect(parse("users find ana").cmd?.name).toBe("users find");
    expect(parse("health").cmd?.name).toBe("status");
    expect(parse("moderation queue").cmd?.name).toBe("reports queue");
    expect(parse("nope").cmd).toBeNull();
  });
  it("tokenizes quotes, including Slack smart quotes", () => {
    expect(tokenize('announce create "Back at 5"')).toEqual(["announce", "create", "Back at 5"]);
    expect(tokenize("x “a b”")).toEqual(["x", "a b"]);
  });
  it("help lists modules and module commands", () => {
    expect(helpText()).toContain("`users`");
    expect(helpText("users")).toContain("/mdp users suspend");
  });
});

describe("Slack signatures", () => {
  const now = 1_800_000_000;
  it("accepts a valid signature inside 5 minutes and refuses replays and forgeries", () => {
    const body = "token=x&text=status";
    const sig = sign(`v0:${now}:${body}`);
    expect(verify(body, String(now), sig, now + 299)).toBe(true);
    expect(verify(body, String(now), sig, now + 301)).toBe(false);
    expect(verify(body + "&x=1", String(now), sig, now)).toBe(false);
    expect(verify(body, String(now), null, now)).toBe(false);
  });
  it("refuses everything while the secret is unset", () => {
    const sig = sign(`v0:${now}:a`);
    vi.stubEnv("SLACK_SIGNING_SECRET", "");
    expect(verify("a", String(now), sig, now)).toBe(false);
  });
});

describe("confirm tokens", () => {
  it("round-trips for the same user before expiry only", () => {
    const t = confirmToken("U1", "users delete ana", 1000);
    expect(readConfirmToken(t, "U1", 1001)).toBe("users delete ana");
    expect(readConfirmToken(t, "U2", 1001)).toBeNull();
    expect(readConfirmToken(t, "U1", 1000 + 11 * 60)).toBeNull();
    expect(readConfirmToken(t.slice(0, -2) + "00", "U1", 1001)).toBeNull();
  });
  it("prompts only for confirm-type commands", () => {
    expect(confirmPrompt("U1", "status")).toBeNull();
    const p = confirmPrompt("U1", "users delete ana") as { blocks: { elements?: { action_id: string }[] }[] };
    expect(p.blocks[1]!.elements!.map((e) => e.action_id)).toEqual(["mdp_confirm", "mdp_cancel"]);
  });
});

describe("alert buttons", () => {
  it("map to /mdp commands plus Acknowledge", () => {
    const b = alertButtons([["Run now", "sources run x"], ["Pause source", "sources pause x"]]);
    expect(b.map((x) => x.value)).toEqual(["cmd:sources run x", "cmd:sources pause x", "ack"]);
    expect(b.every((x) => x.action_id.startsWith("mdp_alert"))).toBe(true);
    expect(button("A", "a", "v").text.text).toBe("A");
  });
});
