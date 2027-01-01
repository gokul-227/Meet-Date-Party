"use client";
// Setting up and editing the dating profile: four named steps (or four sections when editing) beside a live
// preview of the card other people see. Replaces the earlier 13-screen wizard; every field is still here.
import { useEffect, useState } from "react";
import HostLink from "next/link";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Clock,
  Heart,
  ImagePlus,
  MapPin,
  PartyPopper,
  Star,
  X,
} from "lucide-react";
import {
  Button,
  FormCheckbox,
  Input,
  Pill,
  Select,
  Switch,
  Textarea,
} from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { api, patch, remove, type Profile } from "./api";
import { useApp } from "./context";
import {
  GENDERS,
  GENDER_IDENTITIES,
  INTENTION_LABELS,
  ORIENTATIONS,
  PROMPT_TEXT,
} from "./options";
import { Note } from "./parts";
import { AgeRange, DistanceField, GenderGroups } from "./preferences";
import { PhotoCard, ProfileDetails } from "./profile-view";

export const INTERESTS = [
  "Coffee",
  "Art",
  "Hiking",
  "Music",
  "Cooking",
  "Travel",
  "Books",
  "Photography",
  "Design",
  "Cinema",
  "Running",
  "Dogs",
];
const DETAILS = [
  "Looking for",
  "My ideal Sunday",
  "Languages",
  "Lifestyle",
  "Job",
  "School",
];

/**
 * The four steps. `saved` is the number stored in onboarding_step when this step is next; the numbers keep the
 * meaning they had in the 13-screen wizard, so links such as /onboarding?step=10 (photos) still open the right step.
 */
export const SETUP_STEPS = [
  { key: "you", label: "You", title: "Start with you", saved: 1 },
  { key: "photos", label: "Photos", title: "Add your photos", saved: 10 },
  {
    key: "about",
    label: "About you",
    title: "Say a little about you",
    saved: 8,
  },
  {
    key: "where",
    label: "Who and where",
    title: "Who you'd like to meet",
    saved: 5,
  },
] as const;
type StepKey = (typeof SETUP_STEPS)[number]["key"];
/** 13 means "asked to publish": the server publishes by itself once the photo check passes. */
export const PUBLISH_ASKED = 13;

/** Old wizard step number (0-13) to the step that holds the same field. */
export function setupStepFor(n: number): number {
  if (n <= 3) return 0;
  if (n === 10) return 1;
  if (n === 8 || n === 9) return 2;
  return 3;
}
/** Which step to open: the one in the link, else the first one with a required field missing, else where they stopped. */
export function firstSetupStep(p: Profile, wanted: string | null): number {
  if (wanted && /^\d{1,2}$/.test(wanted)) return setupStepFor(Number(wanted));
  // A new profile starts with "You": the name comes from the account, but "I am" must be chosen, not defaulted.
  if (!p.onboarding_step) return 0;
  const missing = missingFor(p);
  for (let i = 0; i < SETUP_STEPS.length; i++)
    if (missing[SETUP_STEPS[i].key].length) return i;
  return setupStepFor(p.onboarding_step ?? 0);
}
/** Required things still missing in each step (same rules as the server's readyToPublish). */
export function missingFor(p: Profile): Record<StepKey, string[]> {
  const photos = p.photos || [];
  return {
    you: p.name?.trim() ? [] : ["your first name"],
    photos: photos.some((x) => x.moderation_status !== "rejected")
      ? []
      : ["a photo of you"],
    about: [
      ...(p.bio?.trim() ? [] : ["a few words about you"]),
      ...(p.interests?.length ? [] : ["one interest"]),
    ],
    where: p.location_consent && p.latitude != null ? [] : ["your area"],
  };
}

export function ProfileSetup({ onboarding = false }: { onboarding?: boolean }) {
  const { me, reload } = useApp(),
    nav = useNavigate(),
    loc = useLocation(),
    wanted = new URLSearchParams(loc.search).get("step");
  // A link such as /profile/edit#dps-photos opens the edit page at that section.
  useEffect(() => {
    if (!onboarding && loc.hash)
      document.getElementById(loc.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [onboarding, loc.hash]);
  const [p, setP] = useState<Profile>({
      ...me!,
      prompts: me!.prompts || [],
      attributes: me!.attributes || {},
    }),
    [step, setStep] = useState(() => firstSetupStep(me!, wanted)),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(""),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    // A new profile has a stored default gender; it counts only once the member picks it.
    [picked, setPicked] = useState(
      !onboarding || (me!.onboarding_step ?? 0) > 0,
    ),
    [result, setResult] = useState<"live" | "waiting" | null>(
      onboarding && !me!.complete && (me!.onboarding_step ?? 0) >= PUBLISH_ASKED
        ? "waiting"
        : onboarding && me!.complete && !wanted
          ? "live"
          : null,
    );
  const pref = p.preferences;
  const set = (k: string, v: unknown) => {
    setSaved("");
    setP((x) => ({ ...x, [k]: v }));
  };
  const setPref = (v: Record<string, unknown>) =>
    set("preferences", { ...pref, ...v });
  const missing = missingFor(p);
  const allMissing = SETUP_STEPS.flatMap((s) => missing[s.key]);
  const last = step === SETUP_STEPS.length - 1;

  function go(n: number) {
    setStep(n);
    setError("");
    window.scrollTo({ top: 0 });
  }
  /** Saves everything typed so far. Nothing is cleared on an error, so the member can fix and retry. */
  async function save(opts: { next?: number; publish?: boolean } = {}) {
    setBusy(true);
    setError("");
    try {
      const r = await patch("/profile/me", {
        name: p.name?.trim() || undefined,
        bio: p.bio,
        gender: p.gender,
        gender_identity: p.gender_identity || null,
        pronouns: p.pronouns || null,
        orientation: p.orientation || null,
        orientation_visible: Boolean(p.orientation_visible),
        intention: p.intention || null,
        prompts: (p.prompts || []).filter((x: { answer: string }) =>
          x.answer.trim(),
        ),
        city: p.city,
        latitude: p.latitude,
        longitude: p.longitude,
        location_consent: p.location_consent,
        interests: p.interests,
        attributes: p.attributes,
        ...(onboarding
          ? {
              onboarding_step: opts.publish
                ? PUBLISH_ASKED
                : SETUP_STEPS[opts.next ?? step].saved,
              ...(opts.publish ? { complete: true } : {}),
            }
          : {}),
      });
      await patch("/profile/preferences", {
        min_age: pref.min_age,
        max_age: pref.max_age,
        distance_km: pref.distance_km,
        genders: pref.genders,
      });
      await reload();
      if (opts.publish) setResult(r?.waiting === "photo" ? "waiting" : "live");
      else if (opts.next !== undefined) go(opts.next);
      else
        setSaved(
          onboarding
            ? "Saved. You can finish the rest later."
            : "Saved. Discover shows the new version now.",
        );
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function upload(f: File) {
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("photo", f);
      const added = await api("/profile/photos", {
        method: "POST",
        body: form,
      });
      setP((x) => ({ ...x, photos: [...x.photos, added] }));
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }
  async function dropPhoto(id: string) {
    try {
      await remove("/profile/photos/" + id);
      setP((x) => ({ ...x, photos: x.photos.filter((y) => y.id !== id) }));
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function makeMain(i: number) {
    const photos = [p.photos[i], ...p.photos.filter((_, j) => j !== i)];
    try {
      await patch("/profile/photos/order", { ids: photos.map((x) => x.id) });
      setP((x) => ({ ...x, photos }));
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function locate() {
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setP((x) => ({
          ...x,
          location_consent: true,
          latitude: Math.round(pos.coords.latitude * 10) / 10,
          longitude: Math.round(pos.coords.longitude * 10) / 10,
        })),
      () =>
        setError(
          "Your browser did not share your location. Allow it in the address bar, then try again.",
        ),
    );
  }

  if (result)
    return (
      <SetupResult result={result} p={me!} onEdit={() => setResult(null)} />
    );

  const sections: Record<StepKey, React.ReactNode> = {
    you: (
      <>
        <Input
          label="First name"
          value={p.name || ""}
          maxLength={60}
          required
          autoComplete="given-name"
          onChange={(e) => set("name", e.target.value)}
        />
        <fieldset className="dt-fieldset">
          <legend>I am</legend>
          <div className="dt-pills" role="radiogroup" aria-label="I am">
            {GENDERS.map(([k, label]) => (
              <Pill
                key={k}
                role="radio"
                aria-checked={picked && p.gender === k}
                aria-pressed={undefined}
                active={picked && p.gender === k}
                icon={
                  picked && p.gender === k ? <Check size={16} /> : undefined
                }
                onClick={() => {
                  setPicked(true);
                  set("gender", k);
                }}
              >
                {label}
              </Pill>
            ))}
          </div>
          <p className="dt-muted dps-hint">
            This decides who sees you in Discover.
          </p>
        </fieldset>
        <details
          className="dps-more"
          open={Boolean(p.gender_identity || p.pronouns || p.orientation)}
        >
          <summary>Identity and pronouns (optional)</summary>
          <Input
            label="Gender identity"
            list="dps-identities"
            maxLength={40}
            value={p.gender_identity || ""}
            placeholder="Choose or type your own"
            onChange={(e) => set("gender_identity", e.target.value)}
          />
          <datalist id="dps-identities">
            {GENDER_IDENTITIES.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <Input
            label="Pronouns"
            maxLength={30}
            value={p.pronouns || ""}
            placeholder="e.g. she/her, they/them"
            onChange={(e) => set("pronouns", e.target.value)}
          />
          <Input
            label="Sexual orientation"
            list="dps-orientations"
            maxLength={40}
            value={p.orientation || ""}
            onChange={(e) => set("orientation", e.target.value)}
          />
          <datalist id="dps-orientations">
            {ORIENTATIONS.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <FormCheckbox
            label="Show my orientation on my profile"
            hint="Hidden unless you tick this."
            checked={Boolean(p.orientation_visible)}
            onChange={(e) => set("orientation_visible", e.target.checked)}
          />
        </details>
      </>
    ),
    photos: (
      <>
        <ul className="dps-photos" aria-label="Your photos">
          {p.photos.map((ph, i) => (
            <li
              key={ph.id}
              className={cx(
                "dps-photo",
                ph.moderation_status === "rejected" && "is-rejected",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- private photo served by the dating service */}
              <img src={ph.url} alt={`Your photo ${i + 1}`} />
              {i === 0 && <span className="dps-photo__main">Main photo</span>}
              {ph.moderation_status === "pending" && (
                <span className="dps-photo__state">
                  <Clock size={14} aria-hidden="true" /> Being checked
                </span>
              )}
              {ph.moderation_status === "rejected" && (
                <span className="dps-photo__state is-bad">
                  Not approved. Please replace it.
                </span>
              )}
              <div className="dps-photo__tools">
                {i > 0 && (
                  <button
                    type="button"
                    onClick={() => void makeMain(i)}
                    aria-label={`Make photo ${i + 1} your main photo`}
                  >
                    <Star size={16} aria-hidden="true" /> Main
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void dropPhoto(ph.id)}
                  aria-label={`Remove photo ${i + 1}`}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
          {p.photos.length < 6 && (
            <li>
              <label className={cx("dps-add", uploading && "is-busy")}>
                {p.photos.length ? (
                  <ImagePlus size={28} aria-hidden="true" />
                ) : (
                  <Camera size={32} aria-hidden="true" />
                )}
                <strong>
                  {uploading
                    ? "Uploading…"
                    : p.photos.length
                      ? "Add another"
                      : "Add your first photo"}
                </strong>
                <small>JPEG, PNG or WebP, up to 8 MB</small>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void upload(f);
                  }}
                />
              </label>
            </li>
          )}
        </ul>
        <p className="dt-muted">
          Our team checks every photo before others see it. Carry on meanwhile:
          your profile goes live as soon as the check is done. Three photos or
          more help people say hello.
        </p>
      </>
    ),
    about: (
      <>
        <Textarea
          label="A few words about you"
          value={p.bio || ""}
          maxLength={500}
          rows={4}
          placeholder="What you like doing on a free evening, what makes you laugh…"
          hint={`${(p.bio || "").length} of 500`}
          onChange={(e) => set("bio", e.target.value)}
        />
        <fieldset className="dt-fieldset">
          <legend>Things you like (pick at least one)</legend>
          <div className="dt-pills">
            {INTERESTS.map((x) => {
              const on = p.interests.includes(x);
              return (
                <Pill
                  key={x}
                  active={on}
                  icon={on ? <Check size={16} /> : undefined}
                  onClick={() =>
                    set(
                      "interests",
                      on
                        ? p.interests.filter((i) => i !== x)
                        : [...p.interests, x].slice(0, 12),
                    )
                  }
                >
                  {x}
                </Pill>
              );
            })}
          </div>
        </fieldset>
        <Select
          label="What are you looking for?"
          value={p.intention || ""}
          onChange={(e) => set("intention", e.target.value || null)}
        >
          <option value="">Prefer not to say</option>
          {Object.entries(INTENTION_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Prompts value={p.prompts} onChange={(v) => set("prompts", v)} />
        <details
          className="dps-more"
          open={DETAILS.some((k) => p.attributes[k])}
        >
          <summary>Job, languages and more (optional)</summary>
          {DETAILS.map((k) => (
            <Input
              key={k}
              label={k}
              value={p.attributes[k] || ""}
              maxLength={150}
              onChange={(e) =>
                set("attributes", { ...p.attributes, [k]: e.target.value })
              }
            />
          ))}
        </details>
      </>
    ),
    where: (
      <>
        <GenderGroups
          value={pref.genders}
          onChange={(genders) => setPref({ genders })}
        />
        <AgeRange
          min={pref.min_age}
          max={pref.max_age}
          onChange={(v) => setPref(v)}
        />
        <DistanceField
          value={pref.distance_km}
          onChange={(distance_km) => setPref({ distance_km })}
        />
        <div className="dps-where">
          <Input
            label="Your city"
            value={p.city || ""}
            maxLength={80}
            autoComplete="address-level2"
            onChange={(e) => set("city", e.target.value)}
          />
          <Switch
            label="Use my area to find people nearby"
            hint="People see a rounded distance, never where you are."
            checked={Boolean(p.location_consent)}
            onChange={(e) =>
              setP((x) => ({
                ...x,
                location_consent: e.target.checked,
                ...(!e.target.checked
                  ? { latitude: null, longitude: null }
                  : {}),
              }))
            }
          />
          {p.location_consent && p.latitude != null ? (
            <p className="dps-ok">
              <MapPin size={16} aria-hidden="true" /> Your area is set
            </p>
          ) : (
            <Button icon={<MapPin size={17} />} onClick={locate}>
              Use my current area
            </Button>
          )}
        </div>
      </>
    ),
  };

  const preview = (
    <aside className="dps-preview" aria-label="Preview of your card">
      <p className="dps-preview__label">How people see you</p>
      <PhotoCard p={{ ...p, age: me!.age }} />
      <ProfileDetails p={p} own title="About you" />
    </aside>
  );

  if (!onboarding)
    return (
      <div className="dps">
        <div className="dps-head">
          <Link
            to="/profile"
            className="dt-round"
            aria-label="Back to your dating profile"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1>Edit dating profile</h1>
            <p>Changes show up in Discover as soon as you save.</p>
          </div>
        </div>
        <div className="dps-grid">
          <div className="dps-form">
            <nav className="dps-jump" aria-label="Sections">
              {SETUP_STEPS.map((s) => (
                <a key={s.key} href={"#dps-" + s.key}>
                  {s.label}
                </a>
              ))}
            </nav>
            {SETUP_STEPS.map((s) => (
              <section
                key={s.key}
                id={"dps-" + s.key}
                className="dt-card dps-section"
                aria-labelledby={"dps-h-" + s.key}
              >
                <h2 id={"dps-h-" + s.key}>{s.label}</h2>
                {sections[s.key]}
              </section>
            ))}
            <Note tone="error">{error}</Note>
            <div className="dps-bar">
              {saved && (
                <span className="dps-saved" role="status">
                  <Check size={16} aria-hidden="true" /> {saved}
                </span>
              )}
              <Button
                variant="primary"
                loading={busy}
                onClick={() => void save()}
              >
                Save profile
              </Button>
            </div>
          </div>
          {preview}
        </div>
      </div>
    );

  const s = SETUP_STEPS[step];
  return (
    <div className="dps dps--setup">
      <div className="dps-head">
        <div>
          <p className="dps-kicker">
            Your dating profile · step {step + 1} of 4
          </p>
          <h1>{s.title}</h1>
        </div>
      </div>
      <ol className="dps-path" aria-label="Steps">
        {SETUP_STEPS.map((x, i) => {
          const done = !missing[x.key].length && i !== step;
          return (
            <li
              key={x.key}
              className={cx(i === step && "is-now", done && "is-done")}
            >
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === step ? "step" : undefined}
              >
                <span className="dps-path__dot" aria-hidden="true">
                  {done ? <Check size={14} /> : i + 1}
                </span>
                <span>{x.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="dps-grid">
        <div className="dps-form">
          <section className="dt-card dps-section" aria-label={s.label}>
            {sections[s.key]}
          </section>
          {last && (
            <div
              className={cx(
                "dt-card dps-ready",
                allMissing.length ? "is-open" : "is-done",
              )}
            >
              {allMissing.length ? (
                <>
                  <h2>Still needed before you can appear</h2>
                  <ul>
                    {SETUP_STEPS.filter((x) => missing[x.key].length).map(
                      (x) => (
                        <li key={x.key}>
                          {missing[x.key].join(" and ")} ·{" "}
                          <button
                            type="button"
                            className="dt-link"
                            onClick={() => go(SETUP_STEPS.indexOf(x))}
                          >
                            {x.label}
                          </button>
                        </li>
                      ),
                    )}
                  </ul>
                </>
              ) : (
                <p>
                  <Heart size={18} aria-hidden="true" /> Everything is ready.
                  Publish to appear in Discover.
                </p>
              )}
            </div>
          )}
          <Note tone="error">{error}</Note>
          {!me!.email_verified && last && (
            <Note tone="warning">
              Confirm your email in{" "}
              <HostLink href="/settings">account settings</HostLink> first.
            </Note>
          )}
          <div className="dps-bar">
            {step > 0 && (
              <Button
                variant="ghost"
                icon={<ArrowLeft size={16} />}
                onClick={() => go(step - 1)}
                disabled={busy}
              >
                Back
              </Button>
            )}
            <button
              type="button"
              className="dt-link dps-later"
              disabled={busy}
              onClick={async () => (await save()) && nav("/profile")}
            >
              Finish later
            </button>
            {last ? (
              <Button
                variant="primary"
                loading={busy}
                disabled={allMissing.length > 0}
                onClick={() => void save({ publish: true })}
              >
                Publish profile
              </Button>
            ) : (
              <Button
                variant="primary"
                loading={busy}
                onClick={() => {
                  if (s.key === "you" && (!picked || !p.name?.trim()))
                    return setError(
                      !p.name?.trim()
                        ? "Add your first name to continue."
                        : "Choose one under “I am” to continue.",
                    );
                  void save({ next: step + 1 });
                }}
              >
                Continue <ArrowRight size={16} aria-hidden="true" />
              </Button>
            )}
          </div>
          {saved && (
            <p className="dps-saved" role="status">
              {saved}
            </p>
          )}
        </div>
        {preview}
      </div>
    </div>
  );
}

function Prompts({
  value,
  onChange,
}: {
  value: { id: string; answer: string }[];
  onChange: (v: { id: string; answer: string }[]) => void;
}) {
  const free = Object.keys(PROMPT_TEXT).filter(
    (k) => !value.some((x) => x.id === k),
  );
  return (
    <fieldset className="dt-fieldset dps-prompts">
      <legend>Conversation starters (optional, up to 3)</legend>
      {value.map((pr, i) => (
        <div key={pr.id} className="dps-prompt">
          <Textarea
            label={PROMPT_TEXT[pr.id]}
            rows={2}
            maxLength={300}
            value={pr.answer}
            onChange={(e) =>
              onChange(
                value.map((x, j) =>
                  j === i ? { ...x, answer: e.target.value } : x,
                ),
              )
            }
          />
          <button
            type="button"
            className="dt-link"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            Remove
          </button>
        </div>
      ))}
      {value.length < 3 && (
        <div className="dt-pills">
          {free.slice(0, 6).map((k) => (
            <Pill
              key={k}
              size="sm"
              onClick={() => onChange([...value, { id: k, answer: "" }])}
            >
              + {PROMPT_TEXT[k]}
            </Pill>
          ))}
        </div>
      )}
    </fieldset>
  );
}

/** After Publish: live now, or waiting only for the photo check (it then goes live by itself). */
function SetupResult({
  result,
  p,
  onEdit,
}: {
  result: "live" | "waiting";
  p: Profile;
  onEdit: () => void;
}) {
  const waiting = result === "waiting";
  const rejected =
    p.photos?.some((x) => x.moderation_status === "rejected") &&
    !p.photos?.some((x) => x.moderation_status !== "rejected");
  return (
    <div className={cx("dps-result", waiting ? "is-waiting" : "is-live")}>
      <div className="dps-result__card">
        <PhotoCard p={p} />
      </div>
      <div className="dps-result__text" role="status">
        <span className="dps-result__icon" aria-hidden="true">
          {waiting ? <Clock size={28} /> : <PartyPopper size={28} />}
        </span>
        <h1>{waiting ? "Your profile is ready" : "You're in Discover"}</h1>
        <p>
          {rejected
            ? "Your photo was not approved. Add another one and your profile goes live once it passes the check."
            : waiting
              ? "It goes live by itself as soon as our team has checked your photo. We'll tell you in your notifications."
              : "People near you can now see your profile. Like someone and, if they like you back, you can chat."}
        </p>
        <div className="dps-result__actions">
          {waiting ? (
            <>
              <HostLink className="ui-btn ui-btn--primary" href="/events">
                Find an event meanwhile
              </HostLink>
              <Button onClick={onEdit}>
                {rejected ? "Add a photo" : "Change something"}
              </Button>
            </>
          ) : (
            <>
              <Link className="ui-btn ui-btn--primary" to="/discover">
                Start discovering <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link className="ui-btn ui-btn--secondary" to="/profile">
                See your profile
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
