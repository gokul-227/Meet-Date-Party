import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-scrub";

// No session replay or logs: free plan quota and privacy.
Sentry.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, enabled: process.env.NODE_ENV === "production", tunnel: true, ...sentryOptions });

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
