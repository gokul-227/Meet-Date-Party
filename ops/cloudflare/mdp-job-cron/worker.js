// Cloudflare Worker "mdp-job-cron" (deployed copy of this file; edit here, then upload, see docs/ops/RUNBOOK.md).
// Crons:
//   "0 */2 * * *"   POST /api/jobs/run with Bearer JOB_SECRET (cleanup + import slice).
//   "*/10 * * * *"  GET /api/health/live keeps the Render free instance warm (it sleeps after 15 min idle);
//                   hourly GET /api/health (DB check) alerts Slack when the site or its DB is down.
// Bindings: JOB_SECRET (secret, required). Optional: SLACK_BOT_TOKEN (secret) + SLACK_CHANNEL (text) for alerts;
// SLACK_OPS_ENABLED=false (text) silences them (kill switch, as in the app).
const BASE = "https://meet-date-party.com";

async function check(path) {
  // A cold start on Render free can take ~50 s, so allow 60 s, and retry once before calling it down.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    try {
      const r = await fetch(BASE + path, { headers: { "user-agent": "mdp-job-cron/health" }, signal: AbortSignal.timeout(60000) });
      const ms = Date.now() - started;
      if (r.ok) return { ok: true, status: r.status, ms, attempt };
      if (attempt === 2) return { ok: false, status: r.status, ms, attempt };
    } catch (e) {
      if (attempt === 2) return { ok: false, status: 0, error: String(e && e.name), ms: Date.now() - started, attempt };
    }
    await new Promise((res) => setTimeout(res, 15000));
  }
}

async function alert(env, text) {
  if (!env.SLACK_BOT_TOKEN || !env.SLACK_CHANNEL || String(env.SLACK_OPS_ENABLED).toLowerCase() === "false") return;
  await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.SLACK_BOT_TOKEN, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ channel: env.SLACK_CHANNEL, text, unfurl_links: false }),
  }).catch(() => {});
}

export default {
  async scheduled(event, env, ctx) {
    if (event.cron === "0 */2 * * *") {
      ctx.waitUntil(
        fetch(BASE + "/api/jobs/run", { method: "POST", headers: { Authorization: "Bearer " + env.JOB_SECRET } }).then(async (r) => {
          console.log("job trigger", r.status);
          if (r.status >= 500) await alert(env, ":rotating_light: [MDP] job trigger failed: HTTP " + r.status);
        }),
      );
      return;
    }
    // Every 10 min: /api/health/live (no DB, so Neon can still scale to zero). First run of each hour:
    // /api/health (DB check), and that is also the only run that may alert, so alerts are at most hourly.
    const hourly = new Date(event.scheduledTime).getUTCMinutes() < 10;
    const path = hourly ? "/api/health" : "/api/health/live";
    ctx.waitUntil(
      check(path).then(async (res) => {
        console.log("health", path, JSON.stringify(res));
        if (!res.ok && hourly)
          await alert(env, `:red_circle: [MDP] ${BASE}${path} failing: status ${res.status}${res.error ? " " + res.error : ""} after ${res.ms} ms`);
      }),
    );
  },
  async fetch() {
    return new Response("Not found", { status: 404 });
  },
};
