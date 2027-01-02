"use client";
import { CalendarDays, MapPin, UsersRound } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useRef, useState } from "react";
import type { ModuleProps } from "../router";
import { CityField, CreatePage } from "../create-page";
import { eventCover } from "@/lib/media/covers";
import { whenText } from "../ev-common";
import { useCity } from "../shell-widgets";
import { ErrorBox, OUTING_KIND_LABELS, SignInPrompt, Skeleton, useAction, useApi } from "../soc-ui";

type FormEvent = { title: string; startsAt: string; slug?: string; category?: string; imageUrl?: string | null };

export function NewOuting({ me }: { me: ModuleProps["me"] }) {
  const params = useSearchParams();
  const eventId = params.get("event") ?? params.get("eventId"); // eventId: links shared before the two were unified
  const ev = useApi<{ event: FormEvent }>(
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
  event: FormEvent | null;
  destination?: { slug: string; name: string } | null;
  venue?: { id: string; slug: string; name: string } | null;
  title?: string;
}) {
  const selected = useCity();
  const router = useRouter();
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
    if (r) router.push(`/outings/${r.id}`);
  }
  // A group for an event is ready to go: everything is filled in, so the rest sits behind one line.
  const more = useRef<HTMLDetailsElement>(null);
  const showMore = () => more.current && (more.current.open = true);
  const type = (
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
  );
  const name = (
      <label>
        Title
        <input
          required
          onInvalid={showMore}
          minLength={3}
          maxLength={120}
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Drinks before the show"
        />
      </label>
  );
  const about = (
      <label>
        Say a few words (optional)
        <textarea
          maxLength={2000}
          rows={4}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="What's the plan? Who would you like to meet?"
        />
      </label>
  );
  const start = (
      <label>
        Starts
        <input
          required
          onInvalid={showMore}
          type="datetime-local"
          value={form.startsAt}
          onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
        />
      </label>
  );
  const size = (
    <fieldset className="goj-pick">
      <legend>How many people, with you?</legend>
      <div>
        {[...new Set([2, 3, 4, 6, 8, 12, form.maxSize])].sort((a, b) => a - b).map((n) => (
          <label key={n}>
            <input type="radio" name="size" className="soc-sr" checked={form.maxSize === n} onChange={() => setForm({ ...form, maxSize: n })} />
            <span>{n}</span>
          </label>
        ))}
      </div>
      <label>
        Another number
        <input type="number" inputMode="numeric" min={2} max={50} value={form.maxSize || ""} onChange={(e) => setForm({ ...form, maxSize: Math.min(50, Number(e.target.value)) })} required />
      </label>
    </fieldset>
  );
  const who = (
    <fieldset className="goj-pick goj-pick--two">
      <legend>Who can see it?</legend>
      <div>
        {([["PUBLIC", "Everyone", "People ask, you say yes or no"], ["INVITE_ONLY", "Only people I invite", "Hidden from everyone else"]] as const).map(([v, l, hint]) => (
          <label key={v}>
            <input type="radio" name="vis" className="soc-sr" checked={form.visibility === v} onChange={() => setForm({ ...form, visibility: v })} />
            <span>
              <b>{l}</b>
              <small>{hint}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <CreatePage
      compact
      title={event ? "Start a group" : "Plan an outing"}
      intro={venue ? "Your group will see the venue. You approve requests." : "Choose who can find your outing and approve requests."}
      art="people"
      preview={{
        cover: "outings",
        image: event?.category ? eventCover(event).src : undefined,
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
      {venue && (
        <p className="mdp-muted">
          Place: <Link href={`/venues/${venue.slug}`}>{venue.name}</Link>
        </p>
      )}
      {!eventId && <CityField name={city?.name} locked={!!preset} />}
      {preset && <button type="button" onClick={() => setChangeCity(true)}>Change city</button>}
      <form className="mdp-form" onSubmit={submit}>
        {event ? (
          <>
            {size}
            {about}
            {who}
            <details className="goj-more" ref={more}>
              <summary>Change name, time or type</summary>
              {name}
              {start}
              {type}
            </details>
          </>
        ) : (
          <>
            {name}
            {start}
            {size}
            {about}
            {type}
            {who}
          </>
        )}
        <ErrorBox error={act.error} />
        <button
          className="mdp-btn mdp-primary"
          disabled={act.busy || (!city && !eventId)}
        >
          {act.busy
            ? "Creating…"
            : !city && !eventId
              ? "Choose a city first"
              : event
                ? "Start the group"
                : "Create outing"}
        </button>
      </form>
      </div>
    </CreatePage>
  );
}
