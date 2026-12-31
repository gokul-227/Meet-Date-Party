// The main app owns Slack credentials, audited policy and delivery tracking.
export async function notifyDatingReport(reportId: string, category: string, env: NodeJS.ProcessEnv = process.env) {
  if (/^(0|false|off|no)$/i.test(env.SLACK_OPS_ENABLED?.trim() ?? "")) return "suppressed";
  if (/^(1|true|on|yes)$/i.test(env.SLACK_DRY_RUN?.trim() ?? "")) return "dry_run";
  if (!env.DATING_REPORT_SECRET || !env.DATING_REPORT_URL) return "unconfigured";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(env.DATING_REPORT_URL, {
        method: "POST",
        redirect: "error",
        headers: { Authorization: `Bearer ${env.DATING_REPORT_SECRET}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reportId, category }),
        signal: AbortSignal.timeout(20000),
      });
      if (response.status === 202) return "accepted";
      if (response.status < 500) break;
    } catch { /* Retry transport errors with the same report id. */ }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
  }
  console.warn("Dating report notification relay failed");
  return "failed";
}
