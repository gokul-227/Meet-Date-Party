import type { ReactNode } from "react";
import type { EmptyArtName } from "@/components/artwork/empty-art";
import { SCENE_TONE, StateScene } from "@/components/artwork/state-scenes";
import { Button } from "./button";
import "./states-journey.css";

/**
 * An empty list or page. With `art` the card itself is the picture: the place's gradient, its own large scene, one
 * sentence and one white button (states-journey.css). Without `art` it stays a small icon + title, for a quiet
 * corner inside a panel. `action` renders the main button; `actions` takes any further nodes after it.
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
  /** The place this list belongs to: picks its scene and colour. */
  art?: EmptyArtName;
  title: string;
  children?: ReactNode;
  action?: { label: string; href?: string; onClick?: () => void };
  actions?: ReactNode;
  headingLevel?: 1 | 2 | 3 | 4;
}) {
  const H = `h${headingLevel}` as "h1" | "h2" | "h3" | "h4";
  return (
    <div className={art ? "ui-empty ui-state" : "ui-empty"} data-tone={art ? SCENE_TONE[art] : undefined} data-art={art}>
      {art ? (
        <span className="ui-state__scene">
          <StateScene name={art} />
        </span>
      ) : (
        icon && (
          <span className="ui-empty__icon" aria-hidden="true">
            {icon}
          </span>
        )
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
