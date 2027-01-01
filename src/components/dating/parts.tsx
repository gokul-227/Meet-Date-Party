"use client";
// Small building blocks shared by every dating screen.
import { HeadArt, type HeadArtName } from "@/components/artwork/head-art";
import React, { useState } from "react";
import HostLink from "next/link";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Check, ChevronRight, ShieldCheck } from "lucide-react";
import type { EmptyArtName } from "@/components/artwork/empty-art";
import { Avatar, Button, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import type { Profile } from "./api";
import { profileChecklist, useApp, useMatches } from "./context";

/** A link inside the dating app that looks like a shared button. */
export function LinkButton({
  to,
  variant = "secondary",
  icon,
  block,
  className,
  children,
  ...rest
}: {
  to: string;
  variant?: "primary" | "secondary" | "soft" | "ghost";
  icon?: React.ReactNode;
  block?: boolean;
  className?: string;
  children?: React.ReactNode;
  "aria-label"?: string;
}) {
  return (
    <Link to={to} className={cx("ui-btn", "ui-btn--" + variant, block && "ui-btn--block", className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}

/** Page title row. `back` shows a round back button (phones always, desktop only when `backAlways`). */
export function PageHead({
  title,
  sub,
  back,
  children,
  art,
}: {
  title: string;
  sub?: React.ReactNode;
  back?: string;
  children?: React.ReactNode;
  /** A drawing on the right: the head becomes a tinted card (main pages, not the Discover deck). */
  art?: HeadArtName;
}) {
  const Tag = art ? "header" : "div";
  return (
    <Tag className="dt-head">
      {back && (
        <Link to={back} className="dt-round dt-head__back" aria-label="Back">
          <ArrowLeft size={20} />
        </Link>
      )}
      <div className="dt-head__text">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="dt-head__actions">{children}</div>}
      {art && <HeadArt name={art} priority />}
    </Tag>
  );
}

export function Card({
  title,
  action,
  className,
  children,
  id,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section className={cx("dt-card", className)} id={id}>
      {title && (
        <div className="dt-card__title">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({
  title,
  text,
  link,
  linkLabel = "Go to Discover",
  art = "heart",
  headingLevel,
  children,
}: {
  title: string;
  text?: React.ReactNode;
  link?: string;
  linkLabel?: string;
  art?: EmptyArtName;
  /** 1 when this is the whole page. */
  headingLevel?: 1 | 2;
  children?: React.ReactNode;
}) {
  return (
    <EmptyState
      art={art}
      headingLevel={headingLevel}
      title={title}
      actions={
        link || children ? (
          <>
            {link && (
              <LinkButton to={link} variant="primary">
                {linkLabel}
              </LinkButton>
            )}
            {children}
          </>
        ) : undefined
      }
    >
      {text}
    </EmptyState>
  );
}
export function LoadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return error ? (
    <div className="dt-card">
      <ErrorState title="This did not load" onRetry={onRetry}>
        {error}
      </ErrorState>
    </div>
  ) : null;
}
export function Note({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "error" | "success" | "warning";
  children: React.ReactNode;
  className?: string;
}) {
  if (!children) return null;
  return (
    <div className={cx("dt-note", "dt-note--" + tone, className)} role={tone === "error" ? "alert" : tone === "success" ? "status" : undefined}>
      {children}
    </div>
  );
}

/** Profile photo, or a plain initial when there is none. Falls back if the file cannot be loaded. */
export function Photo({ p, index = 0, lazy }: { p: Profile; index?: number; lazy?: boolean }) {
  const photo = p.photos?.[index];
  const [failed, setFailed] = useState("");
  if (!photo || failed === photo.id)
    return (
      <span className="dt-nophoto" role="img" aria-label={`${p.name || "This member"} has no photo to show`}>
        {(p.name || "?")[0]}
      </span>
    );
  return (
    <img
      src={photo.url}
      alt={`${p.name}, photo ${index + 1}`}
      loading={lazy ? "lazy" : undefined}
      draggable={false}
      onError={() => setFailed(photo.id)}
    />
  );
}
export function Face({ p, size = 48 }: { p?: Profile | null; size?: number }) {
  return <Avatar user={{ name: p?.name || "?", avatarUrl: p?.photos?.[0]?.url }} size={size} />;
}
export function NameLine({ p }: { p: Profile }) {
  return (
    <>
      {p.name}
      {p.age ? <span className="dt-age">, {p.age}</span> : null}
      {p.verified && <BadgeCheck className="dt-verified" size={20} role="img" aria-label="Photo verified" />}
    </>
  );
}
export const placeLine = (p: Profile) =>
  [p.city, p.distance != null ? `about ${p.distance} km away` : ""].filter(Boolean).join(" · ");
export const shortDate = (v: string) =>
  new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function Pager({
  offset,
  setOffset,
  more,
  size = 20,
}: {
  offset: number;
  setOffset: (n: number) => void;
  more: boolean;
  size?: number;
}) {
  if (!offset && !more) return null;
  return (
    <nav className="dt-pager" aria-label="Pages">
      <Button disabled={!offset} onClick={() => setOffset(Math.max(0, offset - size))}>
        Previous
      </Button>
      <span>Page {Math.floor(offset / size) + 1}</span>
      <Button disabled={!more} onClick={() => setOffset(offset + size)}>
        Next
      </Button>
    </nav>
  );
}

/** Side list of the people you matched with. Only real matches; says so when there are none. */
export function MatchStrip() {
  const { data, error, loading, reload } = useMatches();
  const nav = useNavigate();
  const items = data?.items || [];
  return (
    <Card
      title="Your matches"
      className="dt-strip"
      action={
        items.length ? (
          <Link className="dt-link" to="/matches">
            See all
          </Link>
        ) : null
      }
    >
      {loading ? (
        <div className="dt-strip__row" role="status" aria-label="Loading matches">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} width={64} height={64} circle />
          ))}
        </div>
      ) : error && !data ? (
        <p className="dt-muted">
          Your matches did not load.{" "}
          <button type="button" className="dt-link" onClick={() => void reload()}>
            Try again
          </button>
        </p>
      ) : items.length ? (
        <div className="dt-strip__row">
          {items.slice(0, 8).map((m) => (
            <button
              type="button"
              key={m.id}
              className="dt-strip__item"
              onClick={() => nav("/messages/" + m.conversation_id)}
              aria-label={`Chat with ${m.profile.name}${m.unread ? `, ${m.unread} unread` : ""}`}
            >
              <span className={cx("dt-strip__face", m.unread > 0 && "is-unread")}>
                <Face p={m.profile} size={60} />
                {m.unread > 0 && <span className="dt-count">{m.unread}</span>}
              </span>
              <span className="dt-strip__name">{m.profile.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="dt-muted">No matches yet. When you and someone else like each other, they show up here.</p>
      )}
    </Card>
  );
}
export function SafetyCard() {
  return (
    <Card className="dt-safecard">
      <span className="dt-ico dt-ico--safe" aria-hidden="true">
        <ShieldCheck size={20} />
      </span>
      <div>
        <h2>Stay safe</h2>
        <p>Meet in a public place, tell a friend, and never send money to someone you have not met.</p>
        <Link className="dt-link" to="/safety">
          Open the safety center
        </Link>
      </div>
    </Card>
  );
}

/** What is done and what is left before the profile can join Discover. `linkTo` builds the address of a step. */
export function Checklist({ linkTo, title = "Your profile steps" }: { linkTo: (step: number) => string; title?: string }) {
  const { me } = useApp();
  return (
    <Card title={title}>
      <ul className="dt-check">
        {profileChecklist(me!).map((x) => {
          const body = (
            <>
              <span className={cx("dt-check__mark", x.done && "is-done")} aria-hidden="true">
                {x.done && <Check size={14} strokeWidth={3} />}
              </span>
              <span className="dt-check__text">
                {x.label}
                <span className="sr-only">{x.done ? " (done)" : " (to do)"}</span>
                {x.note && <small>{x.note}</small>}
              </span>
              {!x.done && <ChevronRight size={18} aria-hidden="true" />}
            </>
          );
          return (
            <li key={x.key}>
              {x.done ? <div>{body}</div> : x.step === null ? <HostLink href="/settings">{body}</HostLink> : <Link to={linkTo(x.step)}>{body}</Link>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Placeholder rows for person lists. */
export function TileSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="dt-tiles" role="status" aria-busy="true" aria-label="Loading people">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="dt-tile">
          <Skeleton height="auto" style={{ aspectRatio: "4 / 5", borderRadius: 0 }} />
          <div className="dt-tile__body">
            <Skeleton width="60%" />
            <Skeleton width="80%" />
          </div>
        </div>
      ))}
    </div>
  );
}
