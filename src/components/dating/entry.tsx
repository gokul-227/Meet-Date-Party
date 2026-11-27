"use client";
import dynamic from "next/dynamic";
import type { SocialUser } from "../social-shell";
const DatingApp = dynamic(() => import("./dating-app"), {
  ssr: false,
  loading: () => (
    <div className="dating-loading">Loading your connections…</div>
  ),
});
export default function DatingEntry({
  socialUser,
}: {
  socialUser: SocialUser;
}) {
  return <DatingApp socialUser={socialUser} />;
}
