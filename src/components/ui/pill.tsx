import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/** Rounded chip. Pass `active` for a selected filter (sets aria-pressed), or `href` to render a link. */
export function Pill({
  active,
  href,
  size = "md",
  icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  href?: string;
  size?: "sm" | "md";
  icon?: ReactNode;
}) {
  const cls = cx("ui-pill", size === "sm" && "ui-pill--sm", active && "is-active", className);
  if (href)
    return (
      <Link className={cls} href={href} aria-current={active ? "page" : undefined}>
        {icon}
        {children}
      </Link>
    );
  return (
    <button type="button" className={cls} aria-pressed={active === undefined ? undefined : active} {...rest}>
      {icon}
      {children}
    </button>
  );
}
export const Chip = Pill;

/** Horizontally scrolling row of pills. */
export function PillRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ui-pill-row" role="group" aria-label={label}>
      {children}
    </div>
  );
}

/** Small count / status badge. */
export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "brand" | "danger"; children: ReactNode }) {
  return <span className={cx("ui-badge", tone !== "neutral" && "ui-badge--" + tone)}>{children}</span>;
}
