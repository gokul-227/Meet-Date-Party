import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "success" | "icon";
export type ButtonSize = "sm" | "md" | "lg";
type Common = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** Shows a spinner, sets aria-busy and blocks clicks. */
  loading?: boolean;
  /** Toggle buttons: renders aria-pressed and the selected style. */
  selected?: boolean;
  /** Leading icon (a lucide icon element). */
  icon?: ReactNode;
  className?: string;
  children?: ReactNode;
};
export type ButtonProps = Common &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    /** Render as a Next.js link instead of a button. */
    href?: string;
  };

const classes = ({ variant = "secondary", size = "md", block, loading, selected, className }: Common) =>
  cx(
    "ui-btn",
    "ui-btn--" + variant,
    size !== "md" && "ui-btn--" + size,
    block && "ui-btn--block",
    loading && "is-loading",
    selected && "is-selected",
    className,
  );

/**
 * Button. Variants: primary (brand), secondary (grey), soft (brand tint), ghost, success (green), icon (round grey).
 * Icon-only buttons must pass aria-label.
 */
export function Button({
  variant,
  size,
  block,
  loading,
  selected,
  icon,
  className,
  children,
  href,
  type,
  disabled,
  ...rest
}: ButtonProps) {
  const cls = classes({ variant, size, block, loading, selected, className });
  if (href)
    return (
      <Link
        href={href}
        className={cls}
        aria-label={rest["aria-label"]}
        aria-current={rest["aria-current"]}
        title={rest.title}
      >
        {icon}
        {children}
      </Link>
    );
  return (
    <button
      type={type ?? "button"}
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-pressed={selected === undefined ? undefined : selected}
      {...rest}
    >
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}

/** Round grey icon button. `label` becomes the accessible name and tooltip. */
export function IconButton({
  label,
  children,
  ...rest
}: Omit<ButtonProps, "variant" | "aria-label"> & { label: string }) {
  return (
    <Button variant="icon" aria-label={label} title={label} {...rest}>
      {children}
    </Button>
  );
}
