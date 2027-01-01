import type { CSSProperties } from "react";
import { cx } from "./cx";

/** Shimmering placeholder block. */
export function Skeleton({
  width = "100%",
  height = 12,
  circle = false,
  style,
}: {
  width?: number | string;
  height?: number | string;
  circle?: boolean;
  style?: CSSProperties;
}) {
  return <span className={cx("ui-skel", circle && "ui-skel--circle")} style={{ width, height, ...style }} aria-hidden="true" />;
}

/** Placeholder shaped like a FeedPost; `count` repeats it. */
export function PostSkeleton({ count = 1 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading posts">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="ui-card ui-skel-post">
          <div className="ui-skel-row">
            <Skeleton width={40} height={40} circle />
            <div className="ui-skel-lines">
              <Skeleton width="40%" height={12} />
              <Skeleton width="25%" height={10} />
            </div>
          </div>
          <div className="ui-skel-lines" style={{ marginTop: 16 }}>
            <Skeleton width="92%" />
            <Skeleton width="70%" />
          </div>
          <Skeleton height={180} style={{ marginTop: 16 }} />
        </div>
      ))}
    </div>
  );
}

/** Placeholder list rows (avatar + two lines). */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" style={{ display: "grid", gap: 12 }}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ui-skel-row">
          <Skeleton width={36} height={36} circle />
          <div className="ui-skel-lines">
            <Skeleton width="60%" height={11} />
            <Skeleton width="35%" height={9} />
          </div>
        </div>
      ))}
    </div>
  );
}
