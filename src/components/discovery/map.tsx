"use client";
// Lightweight slippy map (no Leaflet, no paid APIs) using OpenStreetMap raster tiles.
// OSM tile usage policy (https://operations.osmfoundation.org/policies/tiles/): tile.openstreetmap.org is a
// donated, best-effort service for light use. We only request visible tiles at integer zooms, never prefetch
// or bulk-download, and always show the "© OpenStreetMap contributors" attribution. Production traffic needs its
// own tile server or a commercial/OSM-based provider: set NEXT_PUBLIC_MAP_TILE_URL to switch the template.
import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";

export type MapMarker = { id: string; lat: number; lng: number; label: string; tone?: "default" | "night" | "pick" };
export type Bounds = { minLat: number; minLng: number; maxLat: number; maxLng: number };

const TILE = 256;
const TEMPLATE = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const MIN_Z = 2,
  MAX_Z = 18;

export function project(lat: number, lng: number, z: number) {
  const s = TILE * 2 ** z;
  const r = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
  return { x: ((lng + 180) / 360) * s, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * s };
}
export function unproject(x: number, y: number, z: number) {
  const s = TILE * 2 ** z;
  const lng = (x / s) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / s;
  return { lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng: ((((lng + 180) % 360) + 360) % 360) - 180 };
}

export function SlippyMap({
  center,
  zoom: initialZoom = 13,
  markers = [],
  selectedId,
  onSelect,
  onPick,
  onViewChange,
  label = "Map",
  dark = false,
}: {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: MapMarker[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onPick?: (p: { lat: number; lng: number }) => void;
  onViewChange?: (b: Bounds) => void;
  label?: string;
  dark?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 400 });
  const [view, setView] = useState({ ...center, z: initialZoom });
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs from browser state / resets before a fetch
  useEffect(() => setView((v) => ({ ...v, lat: center.lat, lng: center.lng })), [center.lat, center.lng]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault();
      setView((v) => ({ ...v, z: Math.max(MIN_Z, Math.min(MAX_Z, v.z + (ev.deltaY < 0 ? 1 : -1))) }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, []);

  const c = project(view.lat, view.lng, view.z);
  const left = c.x - size.w / 2,
    top = c.y - size.h / 2;

  useEffect(() => {
    if (!onViewChange) return;
    const t = setTimeout(() => {
      const nw = unproject(left, top, view.z),
        se = unproject(left + size.w, top + size.h, view.z);
      onViewChange({ minLat: se.lat, maxLat: nw.lat, minLng: nw.lng, maxLng: se.lng });
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.lat, view.lng, view.z, size.w, size.h]);

  const n = 2 ** view.z;
  const tiles: { key: string; src: string; x: number; y: number }[] = [];
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + size.w) / TILE); tx++)
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + size.h) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      const wx = ((tx % n) + n) % n;
      tiles.push({ key: `${view.z}/${tx}/${ty}`, src: TEMPLATE.replace("{z}", String(view.z)).replace("{x}", String(wx)).replace("{y}", String(ty)), x: tx * TILE - left, y: ty * TILE - top });
    }

  const panBy = (dx: number, dy: number) =>
    setView((v) => {
      const p = project(v.lat, v.lng, v.z);
      return { ...unproject(p.x + dx, p.y + dy, v.z), z: v.z };
    });
  const zoomBy = (d: number) => setView((v) => ({ ...v, z: Math.max(MIN_Z, Math.min(MAX_Z, v.z + d)) }));

  return (
    <div
      ref={box}
      className={"map-box" + (dark ? " map-dark" : "") + (onPick ? " map-pick" : "")}
      role="application"
      aria-label={`${label}. Use arrow keys to pan and plus or minus to zoom.`}
      tabIndex={0}
      onKeyDown={(e) => {
        const step = 80;
        if (e.key === "ArrowLeft") panBy(-step, 0);
        else if (e.key === "ArrowRight") panBy(step, 0);
        else if (e.key === "ArrowUp") panBy(0, -step);
        else if (e.key === "ArrowDown") panBy(0, step);
        else if (e.key === "+" || e.key === "=") zoomBy(1);
        else if (e.key === "-") zoomBy(-1);
        else if (e.key === "Enter" && onPick) onPick({ lat: view.lat, lng: view.lng });
        else return;
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button,a")) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x,
          dy = e.clientY - d.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
        if (d.moved) setView((v) => ({ ...unproject(d.cx - dx, d.cy - dy, v.z), z: v.z }));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (d && !d.moved && onPick) {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          onPick(unproject(left + (e.clientX - r.left), top + (e.clientY - r.top), view.z));
        }
      }}
    >
      <div className="map-tiles" aria-hidden>
        {tiles.map((t) => (
          <img key={t.key} src={t.src} alt="" draggable={false} style={{ transform: `translate(${t.x}px, ${t.y}px)` }} />
        ))}
      </div>
      {markers.map((m) => {
        const p = project(m.lat, m.lng, view.z);
        const x = p.x - left,
          y = p.y - top;
        if (x < -20 || y < -40 || x > size.w + 20 || y > size.h + 20) return null;
        const sel = m.id === selectedId;
        return (
          <button
            key={m.id}
            type="button"
            className={"map-marker" + (sel ? " map-marker-on" : "") + (m.tone === "pick" ? " map-marker-pick" : "")}
            style={{ transform: `translate(${x}px, ${y}px)` }}
            aria-label={m.label}
            aria-pressed={sel}
            title={m.label}
            onClick={() => onSelect?.(m.id)}
          >
            <span aria-hidden />
          </button>
        );
      })}
      <div className="map-zoom">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1)} disabled={view.z >= MAX_Z}>
          <Plus size={16} />
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(-1)} disabled={view.z <= MIN_Z}>
          <Minus size={16} />
        </button>
      </div>
      <div className="map-attr">
        ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap contributors
        </a>
      </div>
    </div>
  );
}
