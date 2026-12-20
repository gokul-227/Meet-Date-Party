"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthState } from "@/components/auth-gate";

/** Whether the viewer is a member. Static pages do not know, so the browser asks once. */
export function useMember(known?: boolean, look = true): boolean {
  const gate = useAuthState();
  const [looked, setLooked] = useState(false);
  const ask = look && known === undefined && !gate.provided;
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
  return known ?? (gate.signedIn || looked);
}

/** Buttons of the closing band: sign-up for visitors, the next step for members. */
export function JoinActions({ query }: { query: string }) {
  const member = useMember();
  const [first, second] = member
    ? [["/go-together", "Find people to go with"], ["/go-together/new", "Start an outing"]]
    : [[`/register${query}`, "Join free"], [`/login${query}`, "Log in"]];
  return (
    <div className="pk-actions">
      <Link className="pk-btn pk-btn--white" href={first[0]}>
        {first[1]}
      </Link>
      <Link className="pk-btn pk-btn--ghost" href={second[0]}>
        {second[1]}
      </Link>
    </div>
  );
}
