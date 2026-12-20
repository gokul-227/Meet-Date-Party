/* Authenticated profile assets bypass shared image optimization caches. */
/* eslint-disable @next/next/no-img-element */
import type { Identity } from "@/lib/types";
export function Avatar({
  user,
  large = false,
}: {
  user: Pick<Identity, "name" | "avatarId"> | null;
  large?: boolean;
}) {
  return (
    <span
      className={"avatar" + (large ? " large" : "")}
      role="img"
      aria-label={user?.name ?? "Meet-Date-Party"}
    >
      {user?.avatarId ? (
        <img alt="" src={"/api/media/" + user.avatarId} />
      ) : (
        (user?.name?.[0] ?? "M")
      )}
    </span>
  );
}
