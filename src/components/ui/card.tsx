import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";
import { Avatar, type AvatarUser } from "./avatar";
import { cx } from "./cx";

/** White (dark: grey) rounded surface with the subtle card shadow. `pad` adds the standard 12/16 padding. */
export function Card({
  as: Tag = "section",
  pad = false,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: "section" | "article" | "div" | "aside"; pad?: boolean }) {
  return (
    <Tag className={cx("ui-card", pad && "ui-card--pad", className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Card section title row: heading on the left, optional "See all" style link on the right. */
export function CardTitle({
  id,
  children,
  action,
  level = 2,
}: {
  id?: string;
  children: ReactNode;
  action?: { label: string; href: string };
  level?: 2 | 3;
}) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className="ui-card__title">
      <H id={id}>{children}</H>
      {action && <Link href={action.href}>{action.label}</Link>}
    </div>
  );
}

/** Post/card header: avatar, name (optionally linked), meta line, and a slot for an overflow menu. */
export function CardHeader({
  user,
  href,
  meta,
  menu,
  online,
}: {
  user: NonNullable<AvatarUser>;
  href?: string;
  meta?: ReactNode;
  menu?: ReactNode;
  online?: boolean;
}) {
  return (
    <div className="ui-card-header">
      {href ? (
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <Avatar user={user} online={online} />
        </Link>
      ) : (
        <Avatar user={user} online={online} />
      )}
      <div className="ui-card-header__text">
        {href ? (
          <Link className="ui-card-header__name" href={href}>
            {user.name}
          </Link>
        ) : (
          <span className="ui-card-header__name">{user.name}</span>
        )}
        {meta && <span className="ui-card-header__meta">{meta}</span>}
      </div>
      {menu}
    </div>
  );
}
