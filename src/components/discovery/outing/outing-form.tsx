"use client";
import { CalendarDays, MapPin, UsersRound } from "lucide-react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import type { ModuleProps } from "../router";
import { CityField, CreatePage } from "../create-page";
import { whenText } from "../ev-common";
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
  const slug = eventId ? null : params.get("city");
  const destination = useApi<{ slug: string; name: string }>(slug ? `cities/${encodeURIComponent(slug)}` : null);
  if (!me) return <SignInPrompt what="create an outing" headingLevel={1} />;
  if (slug && destination.loading) return <Skeleton />;
  if (slug && !destination.data)
    return <ErrorBox error={destination.error || "City not found."} onRetry={destination.reload} />;
  if ((eventId && ev.loading) || (venueSlug && place.loading)) return <Skeleton />;
  if (eventId && !ev.data)
    return (
      <ErrorBox error={ev.error || "Event not found."} onRetry={ev.reload} />
    );
  return <OutingForm key={slug} destination={slug ? destination.data : null} eventId={eventId} event={ev.data?.event ?? null} venue={place.data} title={params.get("title") ?? ""} />;
}

export function OutingForm({
  eventId,
  event,
  destination,
  venue = null,
  title = "",
}: {
  eventId: string | null;
  event: { title: string; startsAt: string } | null;
  destination?: { slug: string; name: string } | null;
  venue?: { id: string; slug: string; name: string } | null;
  title?: string;
}) {
  const selected = useCity();
  const [changeCity, setChangeCity] = useState(false);
  const preset = !changeCity && destination;
  const city = preset || selected;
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
    <CreatePage
      title="Create an outing"
      intro="A small plan with people you approve. Only your city is shown, never your address."
      art="people"
      preview={{
        cover: "outings",
        kicker: OUTING_KIND_LABELS[form.kind],
        title: form.title || "Your plan",
        lines: [
          { icon: CalendarDays, text: form.startsAt ? whenText(new Date(form.startsAt).toISOString()) : "Date and time" },
          { icon: MapPin, text: venue?.name ?? city?.name ?? "Your city" },
          { icon: UsersRound, text: `Up to ${form.maxSize} people` },
        ],
      }}
      steps={[
        form.visibility === "PUBLIC" ? "People ask to join and you decide, one by one." : "Only people you invite can see it.",
        "Accepted members get a private group chat for the details.",
        "Meet in a public place and tell a friend where you are going.",
      ]}
    >
      <div className="ui-card mk-card">
      {event && <p className="mdp-muted">For the event: {event.title}</p>}
      {venue && (
        <p className="mdp-muted">
          Place: <Link href={`/venues/${venue.slug}`}>{venue.name}</Link>
        </p>
      )}
      {!eventId && <CityField name={city?.name} locked={!!preset} />}
      {preset && <button type="button" onClick={() => setChangeCity(true)}>Change city</button>}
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
      </div>
    </CreatePage>
  );
}
