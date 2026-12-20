import type { ReactNode } from "react";
import { EmptyArt, type EmptyArtName } from "@/components/artwork/empty-art";
import { Button } from "./button";

/**
 * Centered icon + title + text + optional call to action, for empty lists and zero results.
 * `action` renders one primary button; `actions` takes any nodes (several buttons, links) and renders after it.
 */
export function EmptyState({
  icon,
  art,
  title,
  children,
  action,
  actions,
  headingLevel = 2,
}: {
  icon?: ReactNode;
  /** A drawing instead of the small icon: for a page or card whose main content is empty. */
  art?: EmptyArtName;
  title: string;
  children?: ReactNode;
  action?: { label: string; href?: string; onClick?: () => void };
  actions?: ReactNode;
  headingLevel?: 1 | 2 | 3 | 4;
}) {
  const H = `h${headingLevel}` as "h1" | "h2" | "h3" | "h4";
  return (
    <div className="ui-empty">
      {art ? (
        <EmptyArt name={art} />
      ) : icon && (
        <span className="ui-empty__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <H className="ui-empty__title">{title}</H>
      {children && <div className="ui-empty__text">{children}</div>}
      {(action || actions) && (
        <div className="ui-empty__actions">
          {action && (
            <Button className="ui-empty__action" variant="primary" href={action.href} onClick={action.onClick}>
              {action.label}
            </Button>
          )}
          {actions}
        </div>
      )}
    </div>
  );
}
