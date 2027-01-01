"use client";
// Small map on detail pages. The map code and its tiles load only when the card scrolls into view, so the first
// paint of the page costs nothing extra.
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const SlippyMap = dynamic(() => import("./map").then((m) => m.SlippyMap), { ssr: false });

export function LazyMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no observer: show at once
      setShow(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((x) => x.isIntersecting)) {
        setShow(true);
        io.disconnect();
      }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div className="ev-map" ref={box}>
      {show && <SlippyMap center={{ lat, lng }} zoom={15} label={label} markers={[{ id: "here", lat, lng, label }]} selectedId="here" />}
    </div>
  );
}
