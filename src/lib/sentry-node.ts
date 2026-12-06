// Sentry for the long-running Node scripts (scripts/worker.ts, scripts/job-worker.ts). Same DSN, release and
// scrubber as the web app; enabled only when NODE_ENV=production and a DSN is set. Failed jobs are captured with a
// `job` tag; recurring jobs check in to Sentry Crons through Sentry.withMonitor so a missed or failed run alerts.
import * as Sentry from "@sentry/node";
import { sentryOptions } from "@/lib/sentry-scrub";

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
export const sentryEnabled = process.env.NODE_ENV === "production" && Boolean(dsn);

export function initWorkerSentry(service: string) {
  if (!sentryEnabled) return;
  Sentry.init({ dsn, ...sentryOptions, tracesSampleRate: 0, initialScope: { tags: { service } } });
}

export function captureJobFailure(job: string, error: unknown, extra: Record<string, unknown> = {}) {
  if (!sentryEnabled) return;
  Sentry.captureException(error instanceof Error ? error : new Error(String(error)), { tags: { job }, extra });
}

export type MonitorConfig = Parameters<typeof Sentry.withMonitor>[2];

/** Runs fn as a Sentry Cron check-in (in_progress -> ok/error); a throw is captured with the job tag and rethrown. */
export async function runMonitored<T>(job: string, fn: () => Promise<T>, monitor?: MonitorConfig): Promise<T> {
  if (!sentryEnabled) return fn();
  try {
    return await (monitor ? Sentry.withMonitor(job, fn, monitor) : fn());
  } catch (e) {
    captureJobFailure(job, e);
    throw e;
  }
}

export const flushSentry = (ms = 2000) => (sentryEnabled ? Sentry.flush(ms) : Promise.resolve(true));
