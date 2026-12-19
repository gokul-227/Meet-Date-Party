"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { useAuthState } from "./auth-gate";

/**
 * Right side of the public bar. Static pages cannot know who is looking, so when `signedIn` is left out the
 * browser asks once; members then get a way back into the app instead of a "Log in" button.
 */
export function PublicBarAccount({ signedIn, home = false }: { signedIn?: boolean; home?: boolean }) {
  const gate = useAuthState();
  const [looked, setLooked] = useState(false);
  const ask = signedIn === undefined && !home && !gate.provided;
  useEffect(() => {
    if (!ask) return;
    let live = true;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => live && setLooked(!!u))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [ask]);
  if (signedIn ?? (gate.signedIn || looked))
    return (
      <div>
        <Link className="pub-login" href="/home">
          Open the app
        </Link>
      </div>
    );
  return (
    <div>
      <Link className="pub-round pub-account" aria-label="Create an account" title="Create an account" href="/register">
        <UserRound size={21} aria-hidden />
      </Link>
      <Link className="pub-login" href={home ? "#join" : "/login"}>
        Log in
      </Link>
    </div>
  );
}
