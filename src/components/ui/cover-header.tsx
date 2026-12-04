/* Cover images come from arbitrary media routes; skip next/image here. */
/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import { Avatar, type AvatarUser } from "./avatar";
import { cx } from "./cx";

/**
 * Profile / group / event header: wide cover image, an avatar overlapping its bottom edge (round for people,
 * square for groups, venues and organisers), title, meta line, actions and an optional tab row (pass `<Tabs/>`).
 */
export function CoverHeader({
  coverUrl,
  coverAlt = "",
  avatar,
  avatarShape = "round",
  avatarSize = 128,
  title,
  meta,
  actions,
  tabs,
  headingLevel = 1,
  className,
}: {
  coverUrl?: string | null;
  coverAlt?: string;
  /** A user for `Avatar` (initials fallback), or any node (e.g. an `<img>` logo). */
  avatar?: AvatarUser | ReactNode;
  avatarShape?: "round" | "square";
  avatarSize?: number;
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  tabs?: ReactNode;
  headingLevel?: 1 | 2;
  className?: string;
}) {
  const H = headingLevel === 1 ? "h1" : "h2";
  const isUser = (v: unknown): v is NonNullable<AvatarUser> =>
    !!v && typeof v === "object" && "name" in v && !("$$typeof" in v);
  return (
    <header className={cx("ui-cover", className)}>
      <div className="ui-cover__image">{coverUrl && <img src={coverUrl} alt={coverAlt} />}</div>
      <div className="ui-cover__body">
        {avatar != null && (
          <div className={cx("ui-cover__avatar", avatarShape === "square" && "ui-cover__avatar--square")}>
            {isUser(avatar) ? <Avatar user={avatar} size={avatarSize} /> : avatar}
          </div>
        )}
        <div className="ui-cover__text">
          <H className="ui-cover__title">{title}</H>
          {meta && <div className="ui-cover__meta">{meta}</div>}
        </div>
        {actions && <div className="ui-cover__actions">{actions}</div>}
      </div>
      {tabs && <div className="ui-cover__tabs">{tabs}</div>}
    </header>
  );
}
