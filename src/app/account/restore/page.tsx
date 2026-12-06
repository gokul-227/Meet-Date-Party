// /account/restore: explains a pending account deletion and lets the owner cancel it by signing in with an email
// code during the 30-day grace period (POST /api/account/delete/cancel).
import { Suspense } from "react";
import type { Metadata } from "next";
import { RestoreAccount } from "@/components/account/restore-account";

export const metadata: Metadata = { title: "Restore your account", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <RestoreAccount />
    </Suspense>
  );
}
