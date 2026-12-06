import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./button";

/** Something failed to load. Says what happened and offers a retry (and optionally another way out). */
export function ErrorState({
  title = "Something went wrong",
  children,
  onRetry,
  retryLabel = "Try again",
  actions,
  headingLevel = 2,
}: {
  title?: string;
  children?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  actions?: ReactNode;
  headingLevel?: 2 | 3 | 4;
}) {
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  return (
    <div className="ui-empty ui-error" role="alert">
      <span className="ui-empty__icon" aria-hidden="true">
        <AlertTriangle size={28} />
      </span>
      <H className="ui-empty__title">{title}</H>
      {children && <div className="ui-empty__text">{children}</div>}
      {(onRetry || actions) && (
        <div className="ui-empty__actions">
          {onRetry && (
            <Button variant="primary" onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
          {actions}
        </div>
      )}
    </div>
  );
}
