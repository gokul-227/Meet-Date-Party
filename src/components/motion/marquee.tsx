"use client";
// A slow row of real items that scrolls sideways. The copy that closes the loop is hidden from screen readers and
// keyboard; hover, focus or the pause button stop it; off screen it stops by itself. With reduced motion it is a
// plain row you can scroll (motion.css), and the copy is not shown.
import { Children, useState, type CSSProperties, type ReactNode } from "react";
import { PauseButton, useRunning } from "./stage";

export function Marquee({
  children,
  label,
  seconds,
  gap = 12,
  className,
}: {
  children: ReactNode;
  /** Names the row for screen readers, e.g. "Events this week". */
  label: string;
  /** One full loop; defaults to about 6 s per item so it reads calmly. */
  seconds?: number;
  gap?: number;
  className?: string;
}) {
  const [paused, setPaused] = useState(false);
  const { ref, running } = useRunning<HTMLDivElement>(paused);
  const items = Children.toArray(children);
  const style = { "--mo-gap": `${gap}px`, "--mo-duration": `${seconds ?? Math.max(20, items.length * 6)}s` } as CSSProperties;
  return (
    <div ref={ref} className={`mo-marquee${className ? ` ${className}` : ""}`} style={style} data-running={running ? "true" : "false"} role="region" aria-label={label}>
      <div className="mo-marquee__track">
        {items.map((child, i) => (
          <div key={`a${i}`} className="mo-marquee__item">{child}</div>
        ))}
        {items.map((child, i) => (
          <div key={`b${i}`} className="mo-marquee__item" data-clone="" aria-hidden="true" inert>
            {child}
          </div>
        ))}
      </div>
      <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} label={label} />
    </div>
  );
}
