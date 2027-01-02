import "./states-journey.css";

/**
 * A list on its way: the same gradient card as the empty and error states, with white rows shimmering where the
 * content will land and one line saying what is coming. It fades in after a beat, so a fast answer never flashes it.
 */
export function LoadingState({
  label = "Loading",
  rows = 3,
  tone = "violet",
}: {
  /** What is loading, said once: "Loading your messages". */
  label?: string;
  rows?: number;
  tone?: "pink" | "red" | "violet" | "gold";
}) {
  return (
    <div className="ui-state-loading" data-tone={tone} role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ui-state-loading__row" aria-hidden="true">
          <span className="ui-state-loading__skel ui-state-loading__dot" />
          <span className="ui-state-loading__lines">
            <span className="ui-state-loading__skel" style={{ width: `${62 - (i % 3) * 12}%` }} />
            <span className="ui-state-loading__skel" style={{ width: `${38 - (i % 2) * 8}%` }} />
          </span>
        </div>
      ))}
      <p className="ui-state-loading__text" aria-hidden="true">
        {label}…
      </p>
    </div>
  );
}
