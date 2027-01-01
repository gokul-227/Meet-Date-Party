"use client";
// Counts a true number up once when it scrolls into view. The server renders the real number, so crawlers, people
// without JavaScript and anything already on the first screen see it at once (no 0 flash); only numbers further
// down start from 0 and count up when they appear. Reduced motion: the number just stays.
import { useEffect, useRef, useState } from "react";

export function countFrame(target: number, t: number): number {
  const eased = 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  return Math.round(target * eased);
}

export function CountUp({ value, format = (n) => n.toLocaleString("en-GB"), ms = 900 }: { value: number; format?: (n: number) => string; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined" || !window.matchMedia) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = el.getBoundingClientRect();
    if (box.top < window.innerHeight && box.bottom > 0) return; // already visible: keep the real number
    setShown(0);
    let frame = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const t = (now - start) / ms;
        setShown(countFrame(value, t));
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, ms]);
  return (
    <span ref={ref}>
      <span className="sr-only">{format(value)}</span>
      <span aria-hidden="true">{format(shown)}</span>
    </span>
  );
}
