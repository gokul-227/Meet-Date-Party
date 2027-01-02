"use client";
// Follow / Following for a creator, wherever creators are listed. Signed-out visitors get the sign-up gate, which
// follows after sign-in. The server sets the state rather than toggling, so a double tap cannot undo it.
import { useState } from "react";
import { UserCheck, UserPlus } from "lucide-react";
import { useAuthState, useRequireAuth } from "@/components/auth-gate";
import { Button, useToast } from "@/components/ui";
import { api } from "@/lib/client";
import type { Creator } from "@/lib/types";

export function FollowButton({
  creator: c,
  className,
  onChange,
}: {
  creator: Pick<Creator, "id" | "name" | "following">;
  className?: string;
  /** Called with the new state after the server agreed. */
  onChange?: (following: boolean) => void;
}) {
  const { signedIn } = useAuthState();
  const gate = useRequireAuth();
  const toast = useToast();
  const [following, setFollowing] = useState(Boolean(c.following));
  const [busy, setBusy] = useState(false);
  const follow = async () => {
    if (!signedIn)
      return gate({ action: "follow", target: c.name, payload: { kind: "api", path: "follow", body: { creatorId: c.id, following: true } } });
    setBusy(true);
    try {
      const r = await api<{ following: boolean }>("follow", { creatorId: c.id, following: !following });
      if (r.following !== following) onChange?.(r.following);
      setFollowing(r.following);
      toast(r.following ? `You follow ${c.name}. Their public posts show on Home.` : `You no longer follow ${c.name}`, "success");
    } catch (e) {
      toast((e as Error).message || "Couldn't follow. Try again.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button
      size="sm"
      className={className}
      variant={following ? "secondary" : "primary"}
      icon={following ? <UserCheck size={16} /> : <UserPlus size={16} />}
      aria-pressed={following}
      aria-label={(following ? "Following " : "Follow ") + c.name}
      loading={busy}
      onClick={follow}
    >
      {following ? "Following" : "Follow"}
    </Button>
  );
}
