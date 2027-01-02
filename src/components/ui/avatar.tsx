/* Profile images are served from authenticated no-store routes; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import { cx } from "./cx";

export type AvatarUser = { name: string; avatarId?: string | null; avatarUrl?: string | null } | null;

const TONES = ["pink", "violet", "orange", "blue", "green", "amber"] as const;
/** The same name always gets the same colour, so a person is recognisable across screens. */
export function avatarTone(name: string): (typeof TONES)[number] {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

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
      data-tone={src ? undefined : avatarTone(name)}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.4)) }}
      role={labelled ? "img" : undefined}
      aria-label={labelled ? name + (online ? " (online)" : "") : undefined}
      aria-hidden={labelled ? undefined : true}
      // Decorative initials are drawn by CSS, so a button's spoken name ("Account menu") is its whole text content.
      data-initials={!src && !labelled ? initials || "?" : undefined}
    >
      {src ? <img alt="" src={src} /> : labelled ? initials || "?" : null}
      {online && <span className="ui-avatar__dot" />}
    </span>
  );
}
