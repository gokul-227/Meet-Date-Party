import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./button";
import "./states-journey.css";

/**
 * Something failed to load: a warm red card that says what happened and gives one way on (retry), plus any other
 * way out in `actions`. Whatever the person typed elsewhere on the page stays where it is.
 */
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
    <div className="ui-empty ui-error ui-state-error" role="alert">
      <span className="ui-empty__icon" aria-hidden="true">
        <AlertTriangle size={28} />
      </span>
      <div className="ui-state-error__copy">
        <H className="ui-empty__title">{title}</H>
        {children && <div className="ui-empty__text">{children}</div>}
      </div>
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
