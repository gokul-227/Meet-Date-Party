// /account/restore: explains a pending account deletion and lets the owner cancel it by signing in with an email
// code during the 30-day grace period (POST /api/account/delete/cancel).
import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { RestoreAccount } from "@/components/account/restore-account";

export const metadata: Metadata = { title: "Restore your account", description: "Cancel the deletion of your Meet-Date-Party account with a code sent to your email.", robots: { index: false, follow: false }, alternates: { canonical: null } };

export default async function Page() {
  await connection(); // per request, for the CSP nonce (src/lib/csp.ts)
  return (
    <Suspense>
      <RestoreAccount />
    </Suspense>
  );
}
