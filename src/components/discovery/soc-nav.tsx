"use client";
// 360px module dashboard nav (Facebook Groups/Events style): heading, module search, sub-destinations,
// primary Create button and a category list. Collapses above the content on tablet/mobile.
import Link from "next/link";
import { useState, type ReactNode } from "react";

/** `icon` is a lucide element, e.g. `<Compass size={20} />`. */
export type NavItem = { href: string; label: string; icon?: ReactNode };
export function ModuleLayout(props: {
  title: string;
  active: string;
  items: NavItem[];
  create: NavItem;
  searchHref?: string; // e.g. "/communities" (adds ?q=)
  categories?: NavItem[];
  children: ReactNode;
}) {
  const [q, setQ] = useState("");
  return (
    <div className="soc-module">
      <nav className="soc-module-nav" aria-label={`${props.title} menu`}>
        <h2>{props.title}</h2>
        {props.searchHref && (
          <form role="search" action={props.searchHref} className="soc-module-search">
            <label className="soc-sr" htmlFor="mod-q">
              Search {props.title.toLowerCase()}
            </label>
            <input id="mod-q" name="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${props.title.toLowerCase()}`} />
          </form>
        )}
        <ul>
          {props.items.map((i) => (
            <li key={i.href}>
              <Link href={i.href} aria-current={props.active === i.href ? "page" : undefined}>
                <span aria-hidden="true">{i.icon}</span> {i.label}
              </Link>
            </li>
          ))}
        </ul>
        <Link className="mdp-btn mdp-primary soc-module-create" href={props.create.href}>
          + {props.create.label}
        </Link>
        {props.categories && props.categories.length > 0 && (
          <>
            <h3>Categories</h3>
            <ul className="soc-module-cats">
              {props.categories.map((c) => (
                <li key={c.href}>
                  <Link href={c.href}>{c.label}</Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </nav>
      <div className="soc-module-main">{props.children}</div>
    </div>
  );
}
