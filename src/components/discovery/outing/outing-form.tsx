"use client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import type { ModuleProps } from "../router";
import { useCity } from "../shell-widgets";
import { ErrorBox, OUTING_KIND_LABELS, SignInPrompt, Skeleton, useAction, useApi } from "../soc-ui";

export function NewOuting({ me }: { me: ModuleProps["me"] }) {
  const params = useSearchParams();
  const eventId = params.get("event") ?? params.get("eventId"); // eventId: links shared before the two were unified
  const ev = useApi<{ event: { title: string; startsAt: string } }>(
    eventId ? `go-together/event/${eventId}` : null,
  );
  // Prefilled by an idea (/ideas/<city>, planHref): a title and, when the idea names a place, its slug.
  const venueSlug = eventId ? null : params.get("venue");
  const place = useApi<{ id: string; slug: string; name: string }>(venueSlug ? `venues/${encodeURIComponent(venueSlug)}` : null);
  if (!me) return <SignInPrompt what="create an outing" headingLevel={1} />;
  if ((eventId && ev.loading) || (venueSlug && place.loading)) return <Skeleton />;
  if (eventId && !ev.data)
    return (
      <ErrorBox error={ev.error || "Event not found."} onRetry={ev.reload} />
    );
  return <OutingForm eventId={eventId} event={ev.data?.event ?? null} venue={place.data} title={params.get("title") ?? ""} />;
}

export function OutingForm({
  eventId,
  event,
  venue = null,
  title = "",
}: {
  eventId: string | null;
  event: { title: string; startsAt: string } | null;
  venue?: { id: string; slug: string; name: string } | null;
  title?: string;
}) {
  const city = useCity();
  const act = useAction();
  const [form, setForm] = useState(() => {
    let startsAt = "";
    if (event) {
      const d = new Date(event.startsAt);
      startsAt = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    }
    return {
      kind: event ? "EVENT_COMPANION" : "GROUP_OUTING",
      title: event ? `Going to ${event.title}`.slice(0, 120) : title.trim().slice(0, 120),
      description: "",
      startsAt,
      maxSize: 4,
      visibility: "PUBLIC",
    };
  });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await act.run<{ id: string }>("outings", {
      ...form,
      startsAt: new Date(form.startsAt).toISOString(),
      citySlug: city?.slug,
      eventId,
      ...(venue ? { venueId: venue.id } : {}),
    });
    if (r) window.location.href = `/outings/${r.id}`;
  }
  return (
    <section className="mdp-card soc-narrow">
      <h1>Create an outing</h1>
      {event && <p className="mdp-muted">For the event: {event.title}</p>}
      {venue && (
        <p className="mdp-muted">
          Place: <Link href={`/venues/${venue.slug}`}>{venue.name}</Link>
        </p>
      )}
      {!eventId && (
        <p className="mdp-muted">
          City:{" "}
          {city?.name ?? "choose a city with the selector at the top first"}
        </p>
      )}
      <form className="mdp-form" onSubmit={submit}>
        <label>
          Type
          <select
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value })}
          >
            {Object.entries(OUTING_KIND_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Title
          <input
            required
            minLength={3}
            maxLength={120}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Drinks before the show"
          />
        </label>
        <label>
          Description
          <textarea
            maxLength={2000}
            rows={4}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="What's the plan? Who would you like to meet?"
          />
        </label>
        <label>
          Starts
          <input
            required
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
          />
        </label>
        <label>
          Group size (including you): {form.maxSize}
          <input
            type="range"
            min={2}
            max={50}
            value={form.maxSize}
            onChange={(e) =>
              setForm({ ...form, maxSize: Number(e.target.value) })
            }
          />
        </label>
        <fieldset className="soc-fieldset">
          <legend>Who can see it</legend>
          <label className="soc-check">
            <input
              type="radio"
              name="vis"
              checked={form.visibility === "PUBLIC"}
              onChange={() => setForm({ ...form, visibility: "PUBLIC" })}
            />{" "}
            Public: anyone can ask to join; you approve each request
          </label>
          <label className="soc-check">
            <input
              type="radio"
              name="vis"
              checked={form.visibility === "INVITE_ONLY"}
              onChange={() => setForm({ ...form, visibility: "INVITE_ONLY" })}
            />{" "}
            Invite only: only people you invite
          </label>
        </fieldset>
        <ErrorBox error={act.error} />
        <button
          className="mdp-btn mdp-primary"
          disabled={act.busy || (!city && !eventId)}
        >
          {act.busy
            ? "Creating…"
            : !city && !eventId
              ? "Choose a city first"
              : "Create outing"}
        </button>
      </form>
    </section>
  );
}
