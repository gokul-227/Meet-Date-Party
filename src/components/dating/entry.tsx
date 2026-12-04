"use client";
import dynamic from "next/dynamic";
import type { SocialUser } from "../social-shell";
import { ProfileCardSkeleton } from "./skeleton";
const DatingApp = dynamic(() => import("./dating-app"), {
  ssr: false,
  loading: () => (
    <div className="dating-loading">
      <ProfileCardSkeleton label="Loading your connections" />
    </div>
  ),
});
export default function DatingEntry({
  socialUser,
}: {
  socialUser: SocialUser;
}) {
  return <DatingApp socialUser={socialUser} />;
}
