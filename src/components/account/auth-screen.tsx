"use client";
// Lightweight standalone client entry for /login, /register, /verify-email and /complete-profile.
// Avoids downloading the full app shell and waiting on /api/me before rendering the form.
import { useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { AuthPanel } from "./auth";

export default function AuthScreen({
  route,
  oauthProviders = [],
  pendingUsername,
  pendingName,
  initialNext = "/home",
  initialError = "",
  inviter,
}: {
  route: string;
  oauthProviders?: { id: string; label: string }[];
  pendingUsername?: string;
  pendingName?: string;
  initialNext?: string;
  initialError?: string;
  inviter?: string;
}) {
  const [error, setError] = useState("");
  return (
    <div className="acc-standalone">
      <header className="acc-standalone__top">
        <Link href="/" className="acc-standalone__brand" aria-label="Meet-Date-Party home">
          <Heart size={18} fill="currentColor" aria-hidden="true" /> Meet-Date-Party
        </Link>
      </header>
      <main id="main-content">
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        <AuthPanel
          route={route}
          setError={setError}
          oauthError={initialError}
          oauthProviders={oauthProviders}
          pendingUsername={pendingUsername}
          pendingName={pendingName}
          initialNext={initialNext}
          inviter={inviter}
        />
      </main>
    </div>
  );
}
