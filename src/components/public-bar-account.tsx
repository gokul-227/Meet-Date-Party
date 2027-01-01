"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMember } from "./public/join-actions";

/**
 * Right side of the public bar. Static pages cannot know who is looking, so when `signedIn` is left out the
 * browser asks once; members then get a way back into the app instead of a "Log in" button.
 * `returnHere`: after joining, the visitor comes back to the page they were reading.
 */
export function PublicBarAccount({ signedIn, home = false, nextQuery: given = "", returnHere = false }: { signedIn?: boolean; home?: boolean; nextQuery?: string; returnHere?: boolean }) {
  const pathname = usePathname();
  const nextQuery = given || (returnHere && !home && pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "");
  const member = useMember(signedIn, !home);
  if (member)
    return (
      <div>
        <Link className="pub-login" href="/home">
          Open the app
        </Link>
      </div>
    );
  return (
    <div>
      <Link className="pub-login" rel="nofollow" href={`/register${nextQuery}`}>
        Join free
      </Link>
      <Link className="pub-account" href={home ? "#join" : `/login${nextQuery}`}>
        Log in
      </Link>
    </div>
  );
}
