// One compact heading for creator tool screens (Your posts, creator profile, studio): icon, title, one line, one action.
import type { ReactNode } from "react";
import "./tool-head.css";

export function ToolHead({ icon, title, sub, action }: { icon: ReactNode; title: string; sub: ReactNode; action?: ReactNode }) {
  return (
    <header className="th">
      <span className="th__icon" aria-hidden="true">
        {icon}
      </span>
      <div className="th__text">
        <h1>{title}</h1>
        <p aria-live="polite">{sub}</p>
      </div>
      {action && <div className="th__action">{action}</div>}
    </header>
  );
}
