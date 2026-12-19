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
        <svg className="adm-login-art" viewBox="0 0 240 120" role="img" aria-label="Illustration of a secure staff workspace">
          <rect x="18" y="18" width="204" height="86" rx="14" fill="#e7f0ff" />
          <circle cx="192" cy="34" r="18" fill="#ffd166" opacity="0.85" />
          <rect x="34" y="34" width="110" height="54" rx="10" fill="#fff" />
          <rect x="46" y="46" width="52" height="7" rx="3.5" fill="#93c5fd" />
          <rect x="46" y="60" width="32" height="6" rx="3" fill="#c4b5fd" />
          <rect x="46" y="72" width="16" height="8" rx="3" fill="#31a24c" />
          <rect x="68" y="68" width="16" height="12" rx="3" fill="#0866ff" />
          <rect x="90" y="63" width="16" height="17" rx="3" fill="#8b5cf6" />
          <rect x="112" y="57" width="16" height="23" rx="3" fill="#ff7a00" />
          <circle cx="176" cy="76" r="20" fill="#0866ff" />
          <path d="M176 64l10 5v7c0 6-4.5 11-10 13-5.5-2-10-7-10-13v-7z" fill="#fff" opacity="0.95" />
          <path d="m171.5 76 3 3 6-6.5" fill="none" stroke="#31a24c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <CodeSignIn next={next} />
      </div>
    </main>
  );
}
