"use client";
// A moving area (hero lights, floating pieces, marquee, product demo). It stops its loops when it is off screen or
// the tab is hidden, carries a pause button (brief: anything moving longer than 5 s can be paused), and on pointer
// devices tilts its .mo-float pieces a little towards the pointer. With reduced motion nothing moves (motion.css).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export function useRunning<T extends HTMLElement>(paused = false) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(true);
  const [tabShown, setTabShown] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0 });
    io.observe(el);
    const onVis = () => setTabShown(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return { ref, running: visible && tabShown && !paused };
}

export function PauseButton({ paused, onToggle, label = "animation" }: { paused: boolean; onToggle: () => void; label?: string }) {
  return (
    <button
      type="button"
      className="mo-pause"
      aria-pressed={paused}
      aria-label={paused ? `Play ${label}` : `Pause ${label}`}
      title={paused ? "Play" : "Pause"}
      onClick={onToggle}
    >
      {paused ? (
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11l9-5.5z" fill="currentColor" /></svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5h3v11H3zM8 1.5h3v11H8z" fill="currentColor" /></svg>
      )}
    </button>
  );
}

export function MotionStage({
  children,
  className,
  style,
  aurora = true,
  parallax = true,
  pauseLabel = "moving lights",
  as: Tag = "div",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  aurora?: boolean;
  parallax?: boolean;
  pauseLabel?: string;
  as?: "div" | "section" | "header";
} & Record<`data-${string}` | `aria-${string}`, string | undefined>) {
  const [paused, setPaused] = useState(false);
  const { ref, running } = useRunning<HTMLDivElement>(paused);
  useEffect(() => {
    const el = ref.current;
    if (!el || !parallax || typeof window === "undefined" || !window.matchMedia) return;
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const box = el.getBoundingClientRect();
        el.style.setProperty("--mo-px", (((e.clientX - box.left) / box.width - 0.5) * 2).toFixed(3));
        el.style.setProperty("--mo-py", (((e.clientY - box.top) / box.height - 0.5) * 2).toFixed(3));
      });
    };
    const onLeave = () => {
      el.style.setProperty("--mo-px", "0");
      el.style.setProperty("--mo-py", "0");
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [parallax, ref]);
  return (
    <Tag ref={ref} className={`mo-stage${className ? ` ${className}` : ""}`} style={style} data-running={running ? "true" : "false"} {...rest}>
      {aurora && <span className="mo-aurora" aria-hidden="true" />}
      {children}
      <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} label={pauseLabel} />
    </Tag>
  );
}
