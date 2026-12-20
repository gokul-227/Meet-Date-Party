// Turns the site's own hook-free SVG components (components/artwork/scenes.tsx) into an SVG string, so the share cards
// (next/og) can draw the same art as an image. react-dom/server is not available to route handlers, and Satori does not
// resolve components inside <svg>.
import { Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

/** SVG attributes that keep their camelCase spelling. */
const KEEP = new Set(["viewBox", "preserveAspectRatio", "gradientUnits", "gradientTransform", "clipPathUnits"]);
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const attrName = (k: string) => (KEEP.has(k) ? k : k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()));

function write(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return esc(String(node));
  if (Array.isArray(node)) return node.map(write).join("");
  if (!isValidElement(node)) return "";
  const { type, props } = node as ReactElement<Record<string, unknown>>;
  if (type === Fragment) return write(props.children as ReactNode);
  if (typeof type === "function") return write((type as (p: unknown) => ReactNode)(props));
  const attrs = Object.entries(props)
    .filter(([k, v]) => k !== "children" && k !== "className" && !k.startsWith("on") && (typeof v === "string" || typeof v === "number"))
    .map(([k, v]) => ` ${attrName(k)}="${esc(String(v))}"`)
    .join("");
  return `<${String(type)}${attrs}>${write(props.children as ReactNode)}</${String(type)}>`;
}

/** Data URI of an <svg> component, drawn at the given size. */
export function svgDataUri(element: ReactElement, width: number, height: number) {
  const svg = write(element).replace(/^<svg/, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"`);
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
