"use client";
// Staff sign-in for the admin host (admin.meet-date-party.com/login): code sign-in only, no public app shell.

import { CodeSignIn } from "@/components/account/code-sign-in";

export function StaffLogin({ next }: { next: string }) {
  return (
    <main className="adm-login">
      <div className="adm-login-card">
        <div className="adm-login-brand">
          <span className="adm-brand__mark" aria-hidden="true">
            MDP
          </span>
          <div>
            <h1>Meet Date Party Admin</h1>
            <p className="mdp-muted">Staff sign-in. We’ll email you a code.</p>
          </div>
        </div>
        <CodeSignIn next={next} />
      </div>
    </main>
  );
}
