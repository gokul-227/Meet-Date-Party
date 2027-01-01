"use client";
// Event create/edit form (/events/new and the Edit tab on /events/:slug/manage).
import { celebrate } from "@/lib/celebrate";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { EURO_PATTERN, centsToEuro, euroToCents } from "@/lib/euro-input";
import { EVENT_CATEGORIES, MUSIC_GENRES } from "@/lib/discovery/taxonomy";
import { describeRrule, repeatChoices, validRrule } from "@/lib/discovery/events-rules";
import type { ModuleProps } from "./router";
import { useCity, type CityChoice } from "./shell-widgets";
import { CityField, CreatePage } from "./create-page";
import { ShareButton } from "@/components/share/share-button";
import { ArrowLeft, ArrowRight, CalendarPlus, Check, ImagePlus, MapPin, Ticket, UsersRound } from "lucide-react";
import { upload } from "@/components/workspace-forms";
import { eventPicturePath } from "@/lib/media/event-picture";
import { eventCover, eventCoverCategory } from "@/lib/media/covers";
import { Loading, NeedSignIn, Status, genreLabel, useApi, whenText, type VenueItemT } from "./ev-common";

export type EventFormValue = {
  title: string;
  description: string;
  category: string;
  genres: string[];
  tags: string;
  start: string; // datetime-local in the browser's zone
  end: string;
  city: string;
  cityName: string;
  venueId: string;
  venueName: string;
  address: string;
  isFree: boolean;
  priceMin: string;
  priceMax: string;
  currency: string;
  ticketUrl: string;
  imageUrl: string;
  capacity: string;
  waitlist: boolean;
  requireApproval: boolean;
  isAdult: boolean;
  recurrence: string;
  visibility: "PUBLIC" | "UNLISTED" | "PRIVATE";
  organizerId: string;
  newOrganizer: string;
  artists: string;
};

const toLocal = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const emptyForm = (city: CityChoice | null): EventFormValue => ({
  title: "",
  description: "",
  category: "social",
  genres: [],
  tags: "",
  start: "",
  end: "",
  city: city?.slug ?? "",
  cityName: city?.name ?? "",
  venueId: "",
  venueName: "",
  address: "",
  isFree: true,
  priceMin: "",
  priceMax: "",
  currency: "EUR",
  ticketUrl: "",
  imageUrl: "",
  capacity: "",
  waitlist: true,
  requireApproval: false,
  isAdult: false,
  recurrence: "",
  visibility: "PUBLIC",
  organizerId: "",
  newOrganizer: "",
  artists: "",
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function formFromEvent(e: any): EventFormValue {
  return {
    ...emptyForm(null),
    title: e.title,
    description: e.description,
    category: e.category,
    genres: e.genres,
    tags: e.tags.join(", "),
    start: toLocal(e.startsAt),
    end: toLocal(e.endsAt),
    city: e.city?.slug ?? "",
    cityName: e.city?.name ?? "",
    venueId: e.venueId ?? "",
    venueName: e.venueName,
    address: e.address,
    isFree: e.isFree,
    priceMin: centsToEuro(e.priceMinCents),
    priceMax: centsToEuro(e.priceMaxCents),
    currency: e.currency,
    ticketUrl: e.ticketUrl,
    imageUrl: e.imageUrl,
    capacity: e.capacity != null ? String(e.capacity) : "",
    waitlist: e.waitlist,
    requireApproval: e.requireApproval,
    isAdult: e.isAdult,
    recurrence: e.recurrence,
    visibility: e.visibility,
    organizerId: e.organizerId ?? "",
    artists: (e.artists as string[]).join(", "),
  };
}

export function toPayload(v: EventFormValue) {
  const cents = (s: string) => {
    const c = euroToCents(s);
    return c === null || Number.isNaN(c) ? null : c;
  };
  return {
    title: v.title,
    description: v.description,
    category: v.category,
    genres: v.genres,
    tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
    startsAt: v.start ? new Date(v.start).toISOString() : "",
    endsAt: v.end ? new Date(v.end).toISOString() : null,
    city: v.city,
    venueId: v.venueId || null,
    venueName: v.venueName,
    address: v.address,
    isFree: v.isFree,
    priceMinCents: v.isFree ? null : cents(v.priceMin),
    priceMaxCents: v.isFree ? null : cents(v.priceMax),
    currency: v.currency.toUpperCase(),
    ticketUrl: v.ticketUrl,
    imageUrl: v.imageUrl,
    capacity: v.capacity ? Number(v.capacity) : null,
    waitlist: v.waitlist,
    requireApproval: v.requireApproval,
    isAdult: v.isAdult,
    recurrence: v.recurrence,
    visibility: v.visibility,
    organizerId: v.organizerId && v.organizerId !== "__new" ? v.organizerId : null,
    newOrganizer: v.organizerId === "__new" && v.newOrganizer.trim() ? { name: v.newOrganizer.trim() } : null,
    artists: v.artists.split(",").map((a) => a.trim()).filter(Boolean),
  };
}

const STEP_NAMES = ["The event", "When and where", "Guests"];
const AUDIENCE = [
  ["PUBLIC", "Everyone", "Shown in events and search"],
  ["UNLISTED", "People with the link", "Not listed anywhere"],
  ["PRIVATE", "Only my guests", "Invited people only"],
] as const;

/** Choose a picture from the phone or computer; until then the picture that fits the type is used. */
function PicturePick({ value, suggested, onChange }: { value: string; suggested: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  return (
    <div className="evf-pic">
      {/* eslint-disable-next-line @next/next/no-img-element -- member upload or a picture from the library */}
      <img src={value || suggested} alt="" />
      <label className="mdp-btn">
        <ImagePlus size={20} aria-hidden /> {busy ? "Uploading…" : value ? "Change picture" : "Add your picture"}
        <input
          type="file"
          className="soc-sr"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            setErr("");
            try {
              onChange(eventPicturePath(await upload(file, "event")));
            } catch (x) {
              setErr((x as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {value && (
        <button type="button" className="mdp-btn" onClick={() => onChange("")}>
          Remove
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}

export function EventForm({ steps = false, initial, submitLabel, onSubmit, cityLocked, city, onChange }: { /** Creating: one step at a time. Editing shows everything. */ steps?: boolean; initial: EventFormValue; /** Selected city while creating; changing it keeps everything typed so far. */ city?: CityChoice | null; /** Every edit, for a live preview. */ onChange?: (v: EventFormValue) => void; submitLabel: string; onSubmit: (v: EventFormValue) => Promise<void>; cityLocked?: boolean }) {
  const [typed, setV] = useState(initial),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState<{ ok?: string; err?: string }>({}),
    [venues, setVenues] = useState<VenueItemT[]>([]),
    [venueQ, setVenueQ] = useState(""),
    [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  // A venue belongs to one city, so it only counts while that city is selected.
  const v: EventFormValue = city && city.slug !== typed.city ? { ...typed, city: city.slug, cityName: city.name, venueId: "" } : typed;
  const set = (p: Partial<EventFormValue>) => {
    const next = { ...v, ...p };
    setV(next);
    onChange?.(next);
  };
  useEffect(() => {
    api<{ id: string; name: string }[]>("organizers?mine=1").then(setOrgs).catch(() => setOrgs([]));
  }, []);
  useEffect(() => {
    if (!v.city) return;
    const t = setTimeout(() => {
      api<{ items: VenueItemT[] }>(`venues?city=${encodeURIComponent(v.city)}&limit=20&sort=name${venueQ ? "&q=" + encodeURIComponent(venueQ) : ""}`)
        .then((r) => setVenues(r.items))
        .catch(() => setVenues([]));
    }, 250);
    return () => clearTimeout(t);
  }, [v.city, venueQ]);
  const form = useRef<HTMLFormElement>(null);
  const [step, goTo] = useState(0),
    [allKinds, setAllKinds] = useState(false);
  const setStep = (n: number) => {
    goTo(n);
    requestAnimationFrame(() => {
      form.current?.querySelector<HTMLElement>(`[data-step="${n}"] legend`)?.focus({ preventScroll: true });
      form.current?.scrollIntoView({ block: "start" });
    });
  };
  const rr = v.recurrence.trim().toUpperCase();
  const rrOk = validRrule(rr);
  const choices = repeatChoices(v.start);
  const [custom, setCustom] = useState(false);
  const repeat = custom || (rr && !choices.some(([rule]) => rule === rr)) ? "custom" : rr;
  return (
    <form
      ref={form}
      className="mdp-form ev-form evf"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        // One step at a time: only what is on screen has to be right, and the cursor goes to what is not.
        const wrong = [...e.currentTarget.querySelectorAll<HTMLInputElement>("fieldset input, fieldset select, fieldset textarea")].find((x) => (!steps || x.closest<HTMLElement>("[data-step]")?.dataset.step === String(step)) && !x.checkValidity());
        if (wrong) {
          const box = wrong.closest("details");
          if (box) box.open = true;
          wrong.reportValidity();
          return;
        }
        if (steps && step < 2) {
          if (step === 1 && (!v.city || !rrOk)) return setMsg({ err: !v.city ? "Choose a city first." : "Check the repeat rule." });
          setMsg({});
          return setStep(step + 1);
        }
        setBusy(true);
        setMsg({});
        try {
          await onSubmit({ ...v, recurrence: rr });
        } catch (x) {
          setMsg({ err: (x as Error).message });
        } finally {
          setBusy(false);
        }
      }}
    >
      {steps && (
        <ol className="evf-steps" aria-label="Steps">
          {STEP_NAMES.map((n, i) => (
            <li key={n} aria-current={i === step ? "step" : undefined}>
              <button type="button" disabled={i > step} onClick={() => setStep(i)}>
                {i < step ? <Check size={17} aria-hidden /> : <b>{i + 1}</b>} {n}
              </button>
            </li>
          ))}
        </ol>
      )}
      <fieldset hidden={steps && step !== 0} data-step="0">
        <legend tabIndex={-1}>What’s happening?</legend>
        <label>
          Name of the event
          <input name="title" required minLength={3} maxLength={140} value={v.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <PicturePick value={v.imageUrl} suggested={eventCover({ category: v.category, title: v.title, slug: "preview" }).src} onChange={(imageUrl) => set({ imageUrl })} />
        <div className="evf-kinds" role="radiogroup" aria-label="Type of event">
          {EVENT_CATEGORIES.map(([k, l], i) => (allKinds || i < 9 || v.category === k) && (
            <label key={k} data-hue={i % 6}>
              <input type="radio" name="category" value={k} className="soc-sr" checked={v.category === k} onChange={() => set({ category: k })} />
              <span>{l}</span>
            </label>
          ))}
          {!allKinds && (
            <button type="button" onClick={() => setAllKinds(true)}>
              More types
            </button>
          )}
        </div>
        <label>
          Tell people about it (optional)
          <textarea name="description" rows={4} maxLength={8000} value={v.description} onChange={(e) => set({ description: e.target.value })} />
        </label>
        <details className="goj-more" open={!steps && !!(v.genres.length || v.artists || v.tags)}>
          <summary>Add music, line-up or tags</summary>
        <div role="group" aria-label="Music genres (up to 8)">
          <span className="ev-label">Music genres (optional, up to 8)</span>
          <div className="mdp-chips">
            {MUSIC_GENRES.map((g) => (
              <button
                type="button"
                key={g}
                className="mdp-chip"
                aria-pressed={v.genres.includes(g)}
                disabled={!v.genres.includes(g) && v.genres.length >= 8}
                onClick={() => set({ genres: v.genres.includes(g) ? v.genres.filter((x) => x !== g) : [...v.genres, g] })}
              >
                {genreLabel(g)}
              </button>
            ))}
          </div>
        </div>
        <label>
          Line-up (artist names, comma-separated)
          <input name="artists" maxLength={2000} value={v.artists} onChange={(e) => set({ artists: e.target.value })} placeholder="e.g. DJ Example, Live Band" />
        </label>
        <label>
          Tags (comma-separated)
          <input name="tags" maxLength={400} value={v.tags} onChange={(e) => set({ tags: e.target.value })} />
        </label>
        </details>
      </fieldset>

      <fieldset hidden={steps && step !== 1} data-step="1">
        <legend tabIndex={-1}>When and where?</legend>
        <div className="ev-row">
          <label>
            Starts
            <input name="start" type="datetime-local" required value={v.start} onChange={(e) => set({ start: e.target.value })} />
          </label>
          <label>
            Ends (optional)
            <input name="end" type="datetime-local" min={v.start || undefined} value={v.end} onChange={(e) => set({ end: e.target.value })} />
          </label>
        </div>
        <small className="mdp-muted">Times use your device&apos;s time zone and are shown to guests in the city&apos;s zone.</small>
        <label>
          Repeats
          <select
            name="repeats"
            value={repeat}
            onChange={(e) => {
              setCustom(e.target.value === "custom");
              if (e.target.value !== "custom") set({ recurrence: e.target.value });
            }}
          >
            <option value="">Does not repeat</option>
            {choices.map(([rule, text]) => (
              <option key={rule} value={rule}>
                {text}
              </option>
            ))}
            <option value="custom">Custom rule…</option>
          </select>
        </label>
        {repeat === "custom" && (
          <label>
            Custom rule (iCalendar RRULE)
            <input name="recurrence" value={v.recurrence} onChange={(e) => set({ recurrence: e.target.value })} placeholder="FREQ=WEEKLY;BYDAY=FR" aria-invalid={!rrOk} aria-describedby="rr-help" />
            <small id="rr-help" className={rrOk ? "mdp-muted" : "mdp-error"}>
              {rr && rrOk ? describeRrule(rr) : "For example FREQ=WEEKLY;BYDAY=FR or FREQ=MONTHLY;BYDAY=-1SA."}
            </small>
          </label>
        )}
        {rr && <small className="mdp-muted">The repeat is shown on the event page and in calendar files. Guests sign up for the first date.</small>}
        <CityField name={v.cityName || undefined} locked={cityLocked} />
        <label>
          Find a venue in this city
          <input name="venueQ" value={venueQ} onChange={(e) => setVenueQ(e.target.value)} placeholder="Search venues" disabled={!v.city} />
        </label>
        <label>
          Venue
          <select name="venueId" value={v.venueId} onChange={(e) => set({ venueId: e.target.value })} disabled={!v.city}>
            <option value="">Not listed (type the place below)</option>
            {v.venueId && !venues.some((x) => x.id === v.venueId) && <option value={v.venueId}>{v.venueName || "Chosen place"}</option>}
            {venues.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        {!v.venueId && (
          <>
            <label>
              Place name
              <input name="venueName" maxLength={140} value={v.venueName} onChange={(e) => set({ venueName: e.target.value })} />
            </label>
            <label>
              Address
              <input name="address" maxLength={300} value={v.address} onChange={(e) => set({ address: e.target.value })} />
            </label>
            <small className="mdp-muted">
              Missing venue? <Link href="/venues/new">Submit it</Link> for review.
            </small>
          </>
        )}
      </fieldset>

      <fieldset hidden={steps && step !== 2} data-step="2">
        <legend tabIndex={-1}>Who can come?</legend>
        <div className="goj-pick goj-pick--two" role="radiogroup" aria-label="Who can see it">
          <div>
            {AUDIENCE.map(([k, l, hint]) => (
              <label key={k}>
                <input type="radio" name="visibility" value={k} className="soc-sr" checked={v.visibility === k} onChange={() => set({ visibility: k })} />
                <span>
                  <b>{l}</b>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className="goj-pick goj-pick--two" role="radiogroup" aria-label="Price">
          <div>
            {([[true, "Free", "Guests answer with one tap"], [false, "Paid", "Tickets from your ticket shop"]] as const).map(([k, l, hint]) => (
              <label key={l}>
                <input type="radio" name="isFree" className="soc-sr" checked={v.isFree === k} onChange={() => set({ isFree: k })} />
                <span>
                  <b>{l}</b>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </div>
        </div>
        {!v.isFree && (
          <div className="ev-row">
            <label>
              Price from (e.g. 4.99)
              <input name="priceMin" type="text" inputMode="decimal" pattern={EURO_PATTERN} title="Amount with at most 2 decimals, for example 4.99" placeholder="4.99" value={v.priceMin} onChange={(e) => set({ priceMin: e.target.value })} />
            </label>
            <label>
              Price up to
              <input name="priceMax" type="text" inputMode="decimal" pattern={EURO_PATTERN} title="Amount with at most 2 decimals, for example 4.99" placeholder="19.99" value={v.priceMax} onChange={(e) => set({ priceMax: e.target.value })} />
            </label>
            <label>
              Currency
              <input name="currency" maxLength={3} pattern="[A-Za-z]{3}" value={v.currency} onChange={(e) => set({ currency: e.target.value })} />
            </label>
          </div>
        )}
        {(!v.isFree || v.ticketUrl) && (
          <>
        <label>
          External ticket link (optional)
          <input name="ticketUrl" type="url" maxLength={2000} value={v.ticketUrl} onChange={(e) => set({ ticketUrl: e.target.value })} placeholder="https://" />
        </label>
        <small className="mdp-muted">Payments are not taken on Meet-Date-Party: link to your ticket provider, or use free RSVPs with QR tickets.</small>
          </>
        )}
        <details className="goj-more" open={!steps && !!(v.capacity || v.requireApproval || v.isAdult || v.organizerId)}>
          <summary>Guest limit, 18+, approval, organiser</summary>
        <div className="ev-row">
          <label>
            Capacity (optional)
            <input name="capacity" type="number" min={1} value={v.capacity} onChange={(e) => set({ capacity: e.target.value })} />
          </label>
          <label className="ev-check">
            <input name="waitlist" type="checkbox" checked={v.waitlist} onChange={(e) => set({ waitlist: e.target.checked })} /> Waitlist when full
          </label>
          <label className="ev-check">
            <input name="requireApproval" type="checkbox" checked={v.requireApproval} onChange={(e) => set({ requireApproval: e.target.checked })} /> Approve each guest
          </label>
        </div>
        <label className="ev-check">
          <input name="isAdult" type="checkbox" checked={v.isAdult} onChange={(e) => set({ isAdult: e.target.checked })} /> 18+ content (reviewed by moderators before it goes live)
        </label>
        <label>
          Publish as
          <select name="organizerId" value={v.organizerId} onChange={(e) => set({ organizerId: e.target.value })}>
            <option value="">Myself (no organizer profile)</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
            <option value="__new">+ Create a new organizer profile</option>
          </select>
        </label>
        {v.organizerId === "__new" && (
          <label>
            Organizer name
            <input name="newOrganizer" required minLength={2} maxLength={100} value={v.newOrganizer} onChange={(e) => set({ newOrganizer: e.target.value })} />
          </label>
        )}
        </details>
        {v.category === "private-party" && v.visibility === "PUBLIC" && <p className="mdp-muted">Public private-party listings are reviewed by moderators before they go live.</p>}
        {v.isAdult && <p className="mdp-muted">A moderator checks 18+ events before they go live.</p>}
      </fieldset>
      <Status msg={msg} />
      <div className="evf-foot">
        {steps && step > 0 && (
          <button className="mdp-btn" type="button" onClick={() => setStep(step - 1)}>
            <ArrowLeft size={19} aria-hidden /> Back
          </button>
        )}
        {steps && step < 2 ? (
          <button className="mdp-btn mdp-primary" type="submit">
            Next: {STEP_NAMES[step + 1].toLowerCase()} <ArrowRight size={19} aria-hidden />
          </button>
        ) : (
          <button className="mdp-btn mdp-primary" type="submit" disabled={busy || !v.city || !rrOk}>
            {busy ? "Saving…" : submitLabel}
          </button>
        )}
      </div>
      {!v.city && (!steps || step > 0) && <small className="mdp-muted">Choose a city to publish.</small>}
    </form>
  );
}

export function EventCreate({ me }: ModuleProps) {
  const city = useCity();
  const params = useSearchParams();
  const group = params.get("community") ?? "";
  // "Host something here" on a place page: the place is already filled in (it must be in the selected city).
  const at = params.get("venue") ?? "";
  const { data: spot, loading: finding } = useApi<VenueItemT & { city: { slug: string; name: string } }>(at && me ? `venues/${encodeURIComponent(at)}` : null);
  const { data: community } = useApi<{ name: string; myStatus: string | null }>(group && me ? `communities/${encodeURIComponent(group)}` : null);
  const [draft, setDraft] = useState(() => emptyForm(null));
  const [done, setDone] = useState<{ id: string; slug: string; status: string; inviteUrl: string | null } | null>(null);
  if (!me) return <NeedSignIn what="create an event" />;
  const start = draft.start ? new Date(draft.start) : null;
  const place = draft.venueName || city?.name || "";
  const review = done?.status === "PENDING_REVIEW";
  const preview = {
    cover: eventCoverCategory(draft.category, draft.title),
    art: true,
    image: eventCover({ imageUrl: draft.imageUrl, category: draft.category, title: draft.title, slug: "preview" }).src,
    kicker: start ? whenText(start.toISOString()) : "Date and time",
    title: draft.title || "Your event title",
    lines: [
      { icon: MapPin, text: place || "City or venue" },
      { icon: Ticket, text: draft.isFree ? "Free" : draft.priceMin ? `From ${draft.priceMin} ${draft.currency.toUpperCase()}` : "Price not set yet" },
    ],
  };
  if (done)
    return (
      <CreatePage
        title={review ? "Submitted for review" : "Your event is live"}
        intro={review ? "A moderator checks events for adults and public private parties. We notify you when it is approved." : "People can find it now. Tell your friends first: early guests bring more guests."}
        art={review ? "calendar" : "ticket"}
        preview={preview}
        steps={review ? ["A moderator reads your event.", "You get a notification with the answer.", "Then it appears in the city guide and guests can RSVP."] : ["Share the link with friends and groups.", "Watch RSVPs come in on the manage page.", "On the day, scan ticket codes at the door with Check-in."]}
      >
      <section className="mdp-card mk-card ev-done">
        <h2>{draft.title}</h2>
        <p className="mdp-muted">{[preview.kicker, place].filter(Boolean).join(" · ")}</p>
        {done.inviteUrl && (
          <p>
            Invite link (shown once; you can generate a new one on the manage page):
            <br />
            <code className="ev-code">{window.location.origin + done.inviteUrl}</code>
          </p>
        )}
        <div className="ev-actions">
          <Link className="mdp-btn mdp-primary" href={`/events/${done.slug}`}>
            View event
          </Link>
          <Link className="mdp-btn" href={`/events/${done.slug}/manage`}>
            Manage guests
          </Link>
          {!review && !done.inviteUrl && (
            <ShareButton className="mdp-btn" path={`/events/${done.slug}`} title={draft.title} text={`${draft.title}${start ? `, ${whenText(start.toISOString())}` : ""}. Are you coming?`} label="Invite friends" />
          )}
        </div>
        <p className="ev-done__more">
          <Link href={`/go-together/new?event=${encodeURIComponent(done.id)}`}>Plan an outing around it</Link>
          {community?.myStatus === "ACTIVE" && <Link href={`/communities/${group}?tab=events`}>Back to {community.name}</Link>}
          <Link href="/events/calendar">Open your calendar</Link>
        </p>
      </section>
      </CreatePage>
    );
  return (
    <CreatePage
      title="Create an event"
      intro="Free to publish. Guests can save it, RSVP and get a QR ticket."
      art="calendar"
      preview={preview}
      steps={[
        "Your event goes live at once. Events for adults and public private parties are checked by a moderator first.",
        "You get a manage page with guests, invite links and door check-in.",
        "You can edit or cancel at any time. Guests are told about a new time, a new place or a cancellation.",
      ]}
    >
      {community?.myStatus === "ACTIVE" && (
        <p className="ui-card ev-import-hint">
          <UsersRound size={20} aria-hidden="true" />
          <span>
            For <b>{community.name}</b>
          </span>
        </p>
      )}
      <p className="ui-card ev-import-hint">
        <CalendarPlus size={20} aria-hidden="true" />
        <span>Many events, or your own calendar? <Link href="/events/import">Add them all at once</Link></span>
      </p>
      {finding ? (
        <Loading label="Loading the place" />
      ) : (
      <EventForm
        steps
        initial={spot && spot.city.slug === city?.slug ? { ...draft, city: spot.city.slug, cityName: spot.city.name, venueId: spot.id, venueName: spot.name } : draft}
        city={city}
        onChange={setDraft}
        submitLabel="Publish event"
        onSubmit={async (v) => {
          setDone(await api("events", { ...toPayload(v), ...(community?.myStatus === "ACTIVE" ? { community: group } : {}) }));
          celebrate();
          window.scrollTo(0, 0); // The button is at the bottom of a long form; the result starts at the top.
        }}
      />
      )}
    </CreatePage>
  );
}
