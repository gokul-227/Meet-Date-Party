/* Profile images are served from authenticated no-store routes; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import { cx } from "./cx";

export type AvatarUser = { name: string; avatarId?: string | null; avatarUrl?: string | null } | null;

/**
 * Round avatar with initials fallback and optional green online dot.
 * Decorative by default (the name is usually printed next to it); pass `labelled` when it stands alone.
 */
export function Avatar({
  user,
  size = 40,
  online = false,
  ring = false,
  labelled = false,
  className,
}: {
  user: AvatarUser;
  size?: number;
  online?: boolean;
  ring?: boolean;
  labelled?: boolean;
  className?: string;
}) {
  const name = user?.name ?? "Meet-Date-Party";
  const src = user?.avatarUrl ?? (user?.avatarId ? "/api/media/" + user.avatarId : null);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={cx("ui-avatar", ring && "ui-avatar--ring", className)}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.4)) }}
      role={labelled ? "img" : undefined}
      aria-label={labelled ? name + (online ? " (online)" : "") : undefined}
      aria-hidden={labelled ? undefined : true}
    >
      {src ? <img alt="" src={src} /> : initials || "?"}
      {online && <span className="ui-avatar__dot" />}
    </span>
  );
}
