"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useNavigate,
  useLocation,
  Navigate,
} from "react-router-dom";
import {
  Heart,
  Bell,
  Shield,
  Star,
  LogOut,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  ArrowRight,
  MapPin,
  Camera,
} from "lucide-react";
import { api, post, patch, remove, type Profile } from "./api";
import {
  IntentionPill,
  ProfileExtras,
  IdentityFields,
  IntentionField,
  PromptsEditor,
  MessageFirstSetting,
  VerificationPanel,
  SafetyTips,
  DatePlans,
  VerificationReview,
  REPORT_CATEGORIES,
} from "./phase9";

import { DatingDuoArt } from "@/components/artwork/scenes";
import { SocialShell, type SocialUser } from "../social-shell";
import { DatingContext, SocialContext, startStep, useApp, useLoad } from "./context";
import { Chats } from "./chat";
import { Likes } from "./likes";
import { Matches } from "./matches";
import { Discover, Person } from "./discover";
import { Empty } from "./parts";
import { Preferences } from "./preferences";
import { DatingShell } from "./shell";
import { ProfileCardSkeleton } from "./skeleton";
import { ListSkeleton } from "@/components/ui";
import { ConfirmDialog, useConfirm } from "@/components/ui/confirm-dialog";
import { PLANS, PRICING_CONTACT_EMAIL, formatEur, getPlan } from "@/lib/plans";
import { useRouter as useNextRouter } from "next/navigation";
function App() {
  const [me, setMe] = useState<Profile | null>(null),
    [ready, setReady] = useState(false),
    [revision, setRev] = useState(0),
    [typing, setTyping] = useState("");
  const socket = useRef<WebSocket | null>(null);
  const reload = useCallback(async () => {
    try {
      setMe(await api("/profile/me"));
    } catch {
      setMe(null);
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const meId = me?.id;
  useEffect(() => {
    if (!meId) return;
    let stopped = false,
      timer: ReturnType<typeof setTimeout>,
      typingTimer: ReturnType<typeof setTimeout>;
    function connect() {
      if (stopped) return;
      const ws = new WebSocket(
        `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/dating/v1/ws`,
      );
      socket.current = ws;
      ws.onmessage = (e) => {
        let d: any;
        try {
          d = JSON.parse(e.data);
        } catch {
          return;
        }
        if (d?.type === "typing") {
          setTyping(d.conversationId);
          clearTimeout(typingTimer);
          typingTimer = setTimeout(() => setTyping(""), 3000);
        } else setRev((x) => x + 1);
      };
      ws.onclose = () => {
        timer = setTimeout(connect, 2500);
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(typingTimer);
      socket.current?.close();
    };
  }, [meId]);
  if (!ready)
    return (
      <div className="loading">
        <ProfileCardSkeleton label="Loading your dating profile" />
      </div>
    );
  return (
    <DatingContext.Provider value={{ me, reload, revision, socket, typing }}>
      <Routes>
        <Route
          path="/"
          element={
            me ? (
              <Navigate to={me.complete ? "/discover" : "/onboarding"} />
            ) : (
              <SharedAccountRedirect />
            )
          }
        />
        <Route path="/login" element={<SharedAccountRedirect />} />
        <Route path="/signup" element={<SharedAccountRedirect signup />} />
        <Route path="/forgot" element={<SharedAccountRedirect />} />
        <Route path="/verify" element={<SharedAccountRedirect />} />
        <Route path="/reset" element={<SharedAccountRedirect />} />
        <Route path="/*" element={me ? <Shell /> : <SharedAccountRedirect />} />
      </Routes>
    </DatingContext.Provider>
  );
}
function ErrorNote({ error }: { error: string }) {
  return error ? (
    <div className="error" role="alert">
      {error}
    </div>
  ) : null;
}
/** Screens that still use the earlier styles. */
const old = (screen: React.ReactNode) => (
  <div className="dating-app">{screen}</div>
);
function Shell() {
  const nextRouter = useNextRouter();
  const { reload } = useApp();
  const logout = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    await reload();
    nextRouter.push("/login");
  };
  return (
    <DatingShell>
      <Routes>
        <Route path="discover" element={<Discover />} />
        <Route path="people/:id" element={<Person />} />
        <Route path="likes" element={<Likes />} />
        <Route path="matches" element={<Matches />} />
        <Route path="messages" element={<Chats />} />
        <Route path="messages/:id" element={<Chats />} />
        <Route path="profile" element={old(<OwnProfile />)} />
        <Route path="profile/edit" element={old(<ProfileEditor />)} />
        <Route path="onboarding" element={old(<ProfileEditor onboarding />)} />
        <Route path="preferences" element={<Preferences />} />
        <Route
          path="settings"
          element={old(<SettingsPage onLogout={logout} />)}
        />
        <Route path="notifications" element={old(<Notifications />)} />
        <Route path="plans" element={old(<Plans />)} />
        <Route path="checkout" element={old(<Checkout />)} />
        <Route path="safety" element={old(<Safety />)} />
        <Route path="account" element={old(<Account />)} />
        <Route path="admin" element={old(<Admin />)} />
        <Route
          path="*"
          element={
            <div className="dt-card">
              <Empty
                title="This page does not exist"
                text="The link may be old or mistyped."
                link="/discover"
              />
            </div>
          }
        />
      </Routes>
    </DatingShell>
  );
}
function Heading({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  );
}
/** Error with a retry button for failed loads. CODE-004. */
function LoadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return error ? (
    <div className="error" role="alert">
      {error}{" "}
      <button type="button" className="text-button" onClick={onRetry}>
        Try again
      </button>
    </div>
  ) : null;
}
function Photo({ p, index = 0 }: { p: Profile; index?: number }) {
  return p.photos?.[index] ? (
    <img
      src={p.photos[index].url}
      alt={`${p.name}, profile photo ${index + 1}`}
    />
  ) : (
    <div className={"synthetic-art art-" + (p.name?.charCodeAt(0) % 4 || 0)}>
      <div className="sun" />
      <div className="head" />
      <div className="body" />
      <span>MEET-DATE-PARTY · {p.name?.toUpperCase()}</span>
    </div>
  );
}
function ProfileCard({
  p,
  detail = false,
  onReact,
}: {
  p: Profile;
  detail?: boolean;
  onReact?: (
    target: { kind: "prompt" | "photo"; ref: string },
    comment?: string,
  ) => Promise<void>;
}) {
  const [image, setImage] = useState(0);
  return (
    <div className="profile-card">
      <div className="photo-frame">
        <Photo p={p} index={image} />
        <div className="photo-bars">
          {Array.from({ length: Math.max(p.photos.length, 1) }, (_, i) => (
            <span key={i} className={i === image ? "current" : ""} />
          ))}
        </div>
        {p.photos.length > 1 && (
          <div className="photo-controls">
            <button
              aria-label="Previous photo"
              onClick={() =>
                setImage((image - 1 + p.photos.length) % p.photos.length)
              }
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next photo"
              onClick={() => setImage((image + 1) % p.photos.length)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
        <div className="photo-label">
          <IntentionPill value={p.intention} />
          <h2>
            {p.name} <span>{p.age}</span>
            {p.verified && <Check className="verified" size={23} />}
          </h2>
          <p>
            <MapPin size={15} />
            {p.city}
            {p.distance != null ? ` · about ${p.distance} km away` : ""}
          </p>
        </div>
      </div>
      <div className="card-bio">
        <p>{p.bio}</p>
        <div className="chips">
          {p.interests.map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
        <ProfileExtras p={p} onReact={onReact} />
        {detail && (
          <>
            <div className="attributes">
              {Object.entries(p.attributes || {}).map(([k, v]) => (
                <p key={k}>
                  <strong>{k}</strong>
                  <span>{v}</span>
                </p>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function Pager({
  offset,
  setOffset,
  more,
}: {
  offset: number;
  setOffset: (n: number) => void;
  more: boolean;
}) {
  if (!offset && !more) return null;
  return (
    <div className="pager">
      <button
        className="outline"
        disabled={!offset}
        onClick={() => setOffset(Math.max(0, offset - 20))}
      >
        Previous
      </button>
      <button
        className="outline"
        disabled={!more}
        onClick={() => setOffset(offset + 20)}
      >
        Next
      </button>
    </div>
  );
}
/** Destructive confirmation on the shared ConfirmDialog primitive (focus trap, Escape, scrim). */
function Confirm({
  title,
  text,
  onCancel,
  onConfirm,
}: {
  title: string;
  text: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmDialog
      open
      danger
      busy={busy}
      title={title}
      message={text}
      onCancel={onCancel}
      onConfirm={async () => {
        setBusy(true);
        try {
          await onConfirm();
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
function OwnProfile() {
  const { me } = useApp();
  return (
    <>
      <Heading
        title="Your dating profile"
        sub="This is how people see you in Discover."
      >
        <Link className="button outline" to="/profile/edit">
          Edit profile
        </Link>
      </Heading>
      <div className="own-profile">
        <div className="narrow">
          <ProfileCard p={me!} detail />
        </div>
        <ProfileChecklist p={me!} />
      </div>
    </>
  );
}
/** What makes the profile easier to say hello to, from the profile itself. */
function ProfileChecklist({ p }: { p: Profile }) {
  const photos = p.photos?.length ?? 0;
  const prompts = (p.prompts || []).filter((x: any) =>
    x?.answer?.trim(),
  ).length;
  const items = [
    {
      done: photos >= 3,
      label: "Photos",
      note: `${photos} added · 3 or more help people say hello`,
    },
    {
      done: p.bio?.trim().length >= 40,
      label: "About you",
      note: p.bio?.trim() ? "A few lines about you" : "Not written yet",
    },
    {
      done: (p.interests?.length ?? 0) >= 3,
      label: "Interests",
      note: `${p.interests?.length ?? 0} chosen`,
    },
    {
      done: prompts > 0,
      label: "Prompts",
      note: prompts
        ? `${prompts} answered`
        : "Answer one to start a conversation",
    },
    {
      done: Boolean(p.verified),
      label: "Photo verification",
      note: p.verified ? "Verified" : "Ask our team in the Safety center",
    },
  ];
  const done = items.filter((i) => i.done).length;
  return (
    <aside className="profile-checklist" aria-label="Profile checklist">
      <h2>Your profile</h2>
      <p>
        {done} of {items.length} done
      </p>
      <div className="profile-meter" aria-hidden="true">
        <span style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul>
        {items.map((i) => (
          <li key={i.label} data-done={i.done || undefined}>
            <span className="profile-check" aria-hidden="true">
              {i.done ? "✓" : ""}
            </span>
            <span>
              <b>{i.label}</b>
              <small>{i.note}</small>
            </span>
          </li>
        ))}
      </ul>
      <Link className="button" to="/profile/edit">
        Edit profile
      </Link>
      <Link className="button outline" to="/safety">
        Safety center
      </Link>
    </aside>
  );
}
const interestOptions = [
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
const steps = [
  "Welcome",
  "Your name",
  "Your birthday",
  "Your gender",
  "Your people",
  "Your location",
  "Your distance",
  "Your age range",
  "Your story",
  "Your interests",
  "Your photos",
  "Profile preview",
  "Ready to connect",
];
function ProfileEditor({ onboarding = false }: { onboarding?: boolean }) {
  const { me, reload } = useApp(),
    nav = useNavigate(),
    wanted = new URLSearchParams(useLocation().search).get("step");
  const [p, setP] = useState<Profile>({ ...me! }),
    // The profile checklist links to one step: /onboarding?step=10.
    [step, setStep] = useState(
      onboarding ? startStep(wanted, me!.onboarding_step) : 0,
    ),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const pref = p.preferences;
  function set(k: string, v: any) {
    setP({ ...p, [k]: v });
  }
  /** Change step and bring its heading back into view; phones stay scrolled down otherwise. */
  function go(n: number) {
    setStep(n);
    window.scrollTo({ top: 0 });
  }
  async function save(next = false) {
    setBusy(true);
    setError("");
    try {
      await patch("/profile/me", {
        name: p.name || undefined,
        bio: p.bio,
        gender: p.gender,
        gender_identity: p.gender_identity || null,
        pronouns: p.pronouns || null,
        orientation: p.orientation || null,
        orientation_visible: Boolean(p.orientation_visible),
        intention: p.intention || null,
        prompts: (p.prompts || []).filter((x: any) => x.answer.trim()),
        city: p.city,
        latitude: p.latitude,
        longitude: p.longitude,
        location_consent: p.location_consent,
        interests: p.interests,
        attributes: p.attributes,
        onboarding_step: next ? Math.min(13, step + 1) : step,
        ...(onboarding && step === 12 && next ? { complete: true } : {}),
      });
      await patch("/profile/preferences", {
        min_age: pref.min_age,
        max_age: pref.max_age,
        distance_km: pref.distance_km,
        genders: pref.genders,
      });
      await reload();
      setMessage(next ? "" : "Your changes are saved.");
      if (next && step < 12) go(step + 1);
      else if (next || onboarding) nav("/discover");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const show = (s: number) => !onboarding || step === s;
  return (
    <>
      <Heading
        title={onboarding ? steps[step] : "Edit dating profile"}
        sub={onboarding ? `Step ${step + 1} of ${steps.length}` : "Changes show up in Discover as soon as you save."}
      />
      <div className="editor form-panel">
        {onboarding && (
          <>
            <progress value={step + 1} max={13} />
            <p className="muted">
              Your progress is saved as you go. Come back whenever you&apos;re
              ready.
            </p>
          </>
        )}
        <ErrorNote error={error} />
        {message && (
          <div className="success" role="status">
            {message}
          </div>
        )}
        {show(0) && (
          <div>
            <h2>A little you goes a long way.</h2>
            <p>
              Show up as yourself. We&apos;ll help you find people who
              appreciate it.
            </p>
          </div>
        )}
        {show(1) && (
          <label>
            First name
            <input
              value={p.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={60}
            />
          </label>
        )}
        {show(2) && (
          <div>
            <h2>Adults only. Always.</h2>
            <p>
              Your birth date was checked at registration. Only your age is
              shown to other members.
            </p>
          </div>
        )}
        {show(3) && (
          <label htmlFor="profile-gender">
            Gender
            <select
              id="profile-gender"
              aria-label="Gender"
              value={p.gender}
              onChange={(e) => set("gender", e.target.value)}
            >
              <option value="woman">Woman</option>
              <option value="man">Man</option>
              <option value="nonbinary">Nonbinary</option>
            </select>
          </label>
        )}
        {show(3) && <IdentityFields p={p} set={set} />}
        {show(4) && (
          <fieldset>
            <legend>Who would you like to meet?</legend>
            {["woman", "man", "nonbinary"].map((g) => (
              <label className="check-row" key={g}>
                <input
                  type="checkbox"
                  checked={pref.genders.includes(g)}
                  onChange={(e) =>
                    set("preferences", {
                      ...pref,
                      genders: e.target.checked
                        ? [...pref.genders, g]
                        : pref.genders.filter((x: string) => x !== g),
                    })
                  }
                />
                {{ woman: "Women", man: "Men", nonbinary: "Nonbinary people" }[g]}
              </label>
            ))}
          </fieldset>
        )}
        {show(5) && (
          <>
            <label>
              City
              <input
                value={p.city}
                onChange={(e) => set("city", e.target.value)}
              />
            </label>
            <p className="muted">
              Your coordinates stay private. We show only approximate distance.
              Discovery requires your location consent.
            </p>
            <label className="check-row">
              <input
                type="checkbox"
                checked={p.location_consent}
                onChange={(e) =>
                  setP({
                    ...p,
                    location_consent: e.target.checked,
                    ...(!e.target.checked
                      ? { latitude: null, longitude: null }
                      : {}),
                  })
                }
              />
              Allow location-based discovery
            </label>
            <button
              className="outline"
              disabled={!p.location_consent}
              onClick={() =>
                navigator.geolocation.getCurrentPosition(
                  (pos) =>
                    setP({
                      ...p,
                      latitude: Math.round(pos.coords.latitude * 10) / 10,
                      longitude: Math.round(pos.coords.longitude * 10) / 10,
                    }),
                  () =>
                    setError(
                      "Location unavailable. Allow access in your browser and retry.",
                    ),
                )
              }
            >
              <MapPin size={17} />
              Use my current location
            </button>
            {p.latitude !== null && (
              <p className="success">Location saved privately</p>
            )}
          </>
        )}
        {show(6) && (
          <label>
            Maximum distance: {pref.distance_km} km
            <input
              type="range"
              min={1}
              max={500}
              value={pref.distance_km}
              onChange={(e) =>
                set("preferences", { ...pref, distance_km: +e.target.value })
              }
            />
          </label>
        )}
        {show(7) && (
          <div className="two-col">
            <label>
              Minimum age
              <input
                type="number"
                min={18}
                max={100}
                value={pref.min_age}
                onChange={(e) =>
                  set("preferences", { ...pref, min_age: +e.target.value })
                }
              />
            </label>
            <label>
              Maximum age
              <input
                type="number"
                min={18}
                max={100}
                value={pref.max_age}
                onChange={(e) =>
                  set("preferences", { ...pref, max_age: +e.target.value })
                }
              />
            </label>
          </div>
        )}
        {show(8) && (
          <>
            <label>
              Your story
              <textarea
                aria-label="Your story"
                value={p.bio}
                maxLength={500}
                onChange={(e) => set("bio", e.target.value)}
                placeholder="A few things that make you, you…"
              />
              <small>{p.bio.length}/500</small>
            </label>
            <IntentionField p={p} set={set} />
            <PromptsEditor
              value={p.prompts || []}
              onChange={(v) => set("prompts", v)}
            />
            {[
              "Looking for",
              "My ideal Sunday",
              "Languages",
              "Lifestyle",
              "Job",
              "School",
            ].map((k) => (
              <label key={k}>
                {k}
                <input
                  value={p.attributes[k] || ""}
                  maxLength={150}
                  onChange={(e) =>
                    set("attributes", { ...p.attributes, [k]: e.target.value })
                  }
                />
              </label>
            ))}
          </>
        )}
        {show(9) && (
          <>
            <h2>Your kind of things</h2>
            <div className="chips selectable">
              {interestOptions.map((x) => (
                <button
                  key={x}
                  aria-pressed={p.interests.includes(x)}
                  className={p.interests.includes(x) ? "chosen" : ""}
                  onClick={() =>
                    set(
                      "interests",
                      p.interests.includes(x)
                        ? p.interests.filter((i) => i !== x)
                        : [...p.interests, x].slice(0, 12),
                    )
                  }
                >
                  {x}
                </button>
              ))}
            </div>
          </>
        )}
        {show(10) && (
          <>
            <h2>Show a little personality</h2>
            <p>JPEG, PNG or WebP, up to 8 MB. First photo is your cover.</p>
            <div className="photo-grid">
              {p.photos.map((photo, i) => (
                <div key={photo.id}>
                  <img src={photo.url} alt={"Your photo " + (i + 1)} />
                  {photo.moderation_status === "pending" && (
                    <small>Awaiting review</small>
                  )}
                  {photo.moderation_status === "rejected" && (
                    <small>Not approved. Please replace this photo.</small>
                  )}
                  <button
                    aria-label={"Remove photo " + (i + 1)}
                    className="icon-button"
                    onClick={async () => {
                      try {
                        await remove("/profile/photos/" + photo.id);
                        set(
                          "photos",
                          p.photos.filter((x) => x.id !== photo.id),
                        );
                        await reload();
                      } catch (e: any) {
                        setError(e.message);
                      }
                    }}
                  >
                    <X size={16} />
                  </button>
                  {i > 0 && (
                    <button
                      className="text-button"
                      onClick={async () => {
                        const photos = [...p.photos];
                        [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]];
                        try {
                          await patch("/profile/photos/order", {
                            ids: photos.map((x) => x.id),
                          });
                          set("photos", photos);
                        } catch (e: any) {
                          setError(e.message);
                        }
                      }}
                    >
                      Move earlier
                    </button>
                  )}
                </div>
              ))}
            </div>
            <label className="upload">
              <Camera />
              Add photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setBusy(true);
                  setError("");
                  try {
                    const form = new FormData();
                    form.append("photo", f);
                    const result = await api("/profile/photos", {
                      method: "POST",
                      body: form,
                    });
                    set("photos", [...p.photos, result]);
                    await reload();
                  } catch (e: any) {
                    setError(e.message);
                  } finally {
                    setBusy(false);
                    e.target.value = "";
                  }
                }}
              />
            </label>
          </>
        )}
        {show(11) && <ProfileCard p={p} detail />}
        {onboarding && show(12) && (
          <>
            <h2>You&apos;re almost there.</h2>
            <p>
              We&apos;ll check that your email, photo and profile details are
              ready. Then it&apos;s time for your next hello.
            </p>
          </>
        )}
        <div className="form-actions">
          {onboarding && step > 0 && (
            <button className="outline" onClick={() => go(step - 1)}>
              Back
            </button>
          )}
          <button disabled={busy} onClick={() => save(onboarding)}>
            {busy
              ? "Saving…"
              : onboarding
                ? step === 12
                  ? "Join discovery"
                  : "Save & continue"
                : "Save profile"}
            <ArrowRight size={16} />
          </button>
          {onboarding && (
            <button
              className="text-button"
              disabled={busy}
              onClick={() => save(false)}
            >
              Save for later
            </button>
          )}
        </div>
      </div>
    </>
  );
}
function SettingsPage({ onLogout }: { onLogout: () => Promise<void> }) {
  const { me, reload } = useApp();
  const [error, setError] = useState("");
  async function update(d: unknown) {
    try {
      await patch("/profile/me", d);
      await reload();
    } catch (e: any) {
      setError(e.message);
    }
  }
  return (
    <>
      <Heading title="Dating settings" sub="Who can see you, and what we tell you about." />
      <div className="form-panel">
        <h2>Privacy & discovery</h2>
        <label className="check-row">
          <input
            type="checkbox"
            checked={me!.visible}
            onChange={(e) => update({ visible: e.target.checked })}
          />
          Show me in discovery
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={me!.hide_distance}
            onChange={(e) => update({ hide_distance: e.target.checked })}
          />
          Hide my distance
        </label>
        <MessageFirstSetting me={me!} update={update} />
        <label className="check-row">
          <input
            type="checkbox"
            checked={me!.location_consent}
            onChange={(e) => update({ location_consent: e.target.checked })}
          />
          Location consent
        </label>
        <Link to="/profile/edit">Update location and profile</Link>
        <h2>Notifications</h2>
        {["match", "message", "like", "account"].map((k) => (
          <label className="check-row" key={k}>
            <input
              type="checkbox"
              checked={me!.notification_preferences[k]}
              onChange={(e) =>
                update({
                  notification_preferences: {
                    ...me!.notification_preferences,
                    [k]: e.target.checked,
                  },
                })
              }
            />
            {{ match: "New matches", message: "New messages", like: "New likes", account: "Account updates" }[k]}
          </label>
        ))}
        <div className="settings-links">
          <Link to="/preferences">
            Discovery preferences <ChevronRight size={18} />
          </Link>
          <Link to="/plans">
            Membership & billing <ChevronRight size={18} />
          </Link>
          <Link to="/safety">
            Safety & blocked people <ChevronRight size={18} />
          </Link>
          <Link to="/account">
            Account management <ChevronRight size={18} />
          </Link>
        </div>
        <ErrorNote error={error} />
        <button
          className="outline"
          onClick={() => onLogout().catch((e) => setError(e.message))}
        >
          <LogOut size={17} />
          Log out
        </button>
      </div>
    </>
  );
}
/** Where each kind of dating notification leads. */
const NOTIFICATION_LINKS: Record<string, string> = {
  match: "/matches",
  message: "/messages",
  like: "/likes",
};
function Notifications() {
  const [offset, setOffset] = useState(0);
  const { data, error, loading, reload } = useLoad(
    "/notifications?offset=" + offset,
  );
  return (
    <>
      <Heading title="Dating notifications" sub="Likes, matches and messages." />
      <LoadError error={error} onRetry={reload} />
      {loading && !error ? (
        <div className="notification-list">
          <ListSkeleton rows={4} />
        </div>
      ) : error && !data ? null : data?.items.length ? (
        <div className="notification-list">
          {data.items.map((n: any) => (
            <div
              key={n.id}
              className={"notification " + (!n.read_at ? "unread" : "")}
            >
              <Bell size={20} />
              <div>
                <strong>
                  {NOTIFICATION_LINKS[n.kind] ? (
                    <Link to={NOTIFICATION_LINKS[n.kind]}>{n.body}</Link>
                  ) : (
                    n.body
                  )}
                </strong>
                <p>{new Date(n.created_at).toLocaleString("en-GB")}</p>
              </div>
              {!n.read_at && (
                <button
                  className="text-button"
                  onClick={async () => {
                    await patch("/notifications/" + n.id + "/read", {});
                    await reload();
                  }}
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty
          art="bell"
          title="No dating updates yet"
          text="New likes, matches and messages show up here."
        />
      )}
      <Pager
        offset={offset}
        setOffset={setOffset}
        more={data?.items.length === 20}
      />
    </>
  );
}
function Plans() {
  const { data, error, reload } = useLoad("/subscriptions");
  return (
    <>
      <Heading
        title="Membership"
        sub="Every paid plan is free while we launch. We'll tell you before any charge."
      />
      <LoadError error={error} onRetry={reload} />
      <div className="plans">
        {PLANS.map((plan) => (
          <div
            className={"plan " + (plan.recommended ? "featured" : "")}
            key={plan.id}
          >
            <Star size={25} />
            <h2>
              {plan.name}
              {plan.recommended && <span className="pill">Recommended</span>}
            </h2>
            <p>{plan.tagline}</p>
            <div className="plan-price">
              {plan.contactOnly
                ? "Contact us"
                : plan.monthlyCents === 0
                  ? "€0"
                  : "€0 today"}
              <small>
                {plan.contactOnly
                  ? "Custom plan · Free during launch"
                  : plan.monthlyCents === 0
                    ? "Free forever"
                    : `Standard price ${formatEur(plan.monthlyCents!)}/mo (${formatEur(plan.yearlyCents!)}/yr)`}
              </small>
            </div>
            <ul>
              {plan.highlights.map((f) => (
                <li key={f}>
                  <Check size={16} />
                  {f}
                </li>
              ))}
            </ul>
            {data?.plan && getPlan(data.plan).id === plan.id ? (
              <span className="plan-current">
                <Check size={17} aria-hidden="true" /> Your current plan
              </span>
            ) : plan.contactOnly ? (
              <a
                className="button"
                href={`mailto:${PRICING_CONTACT_EMAIL}?subject=${encodeURIComponent("Meet-Date-Party Business plan")}`}
              >
                Contact us <ArrowRight size={17} />
              </a>
            ) : (
              <a className="button" href="/pricing">
                Compare plans <ArrowRight size={17} />
              </a>
            )}
          </div>
        ))}
      </div>
      <p className="muted">
        Paid plans are free while we launch. Nobody is charged.{" "}
        <a href="/pricing">See full comparison and FAQ</a>.
      </p>
      <div className="form-panel">
        <h2>Your membership history</h2>
        {data?.history.length ? (
          data.history.map((s: any) => (
            <p key={s.id}>
              {s.plan} · {s.status} ·{" "}
              {new Date(s.created_at).toLocaleDateString("en-GB", { timeZone: "UTC" })}
            </p>
          ))
        ) : (
          <p className="muted">No paid membership yet.</p>
        )}
      </div>
    </>
  );
}
function Checkout() {
  const { data, error, loading, reload } = useLoad("/subscriptions");
  return (
    <>
      <Heading title="Your membership" />
      <LoadError error={error} onRetry={reload} />
      {loading && !error && <ListSkeleton rows={2} />}
      <div className="form-panel">
        <h2>
          {data?.plan && data.plan !== "free"
            ? "Your membership is active"
            : data
              ? "You are on the Free plan"
              : "Checking your plan"}
        </h2>
        <p>
          Every paid plan is free while we launch, so there is nothing to pay.
        </p>
        <Link to="/plans">View membership status</Link>
      </div>
    </>
  );
}
function Safety() {
  const askConfirm = useConfirm();
  const user = new URLSearchParams(location.search).get("user");
  const { data, reload } = useLoad("/blocks");
  const { me } = useApp();
  const { data: matchList } = useLoad("/matches?limit=50");
  const people: { peer_id: string; profile: Profile }[] =
    matchList?.items || [];
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [confirm, setConfirm] = useState(false);
  return (
    <>
      <Heading
        title="Safety center"
        sub="Report or block someone, get verified and share your date plans."
      />
      <ErrorNote error={error} />
      {message && <div className="success">{message}</div>}
      <div className="safety-grid">
        <div className="safety-stack">
        <div className="form-panel">
          <Shield size={30} />
          <h2>Meeting someone new</h2>
          <p>
            Take your time getting to know someone. Keep personal details
            private, meet in a public place and tell someone you trust where
            you&apos;re going.
          </p>
          <p>
            Never send money to someone you haven&apos;t met. If something feels
            wrong, you can end the conversation, block or report.
          </p>
          <p>
            If you are in immediate danger, contact your local emergency
            services.
          </p>
          <p>
            <a href="/safety">Read the full Meet-Date-Party safety guide</a>
          </p>
        </div>
        <SafetyTips />
      <div className="form-panel">
      <h2>Blocked people</h2>
      {data?.items.length ? (
        data.items.map((p: any) => (
          <div className="notification" key={p.id}>
            <strong>{p.name}</strong>
            <button
              className="text-button"
              onClick={async () => {
                if (
                  !(await askConfirm({
                    title: `Unblock ${p.name}?`,
                    message:
                      "This also unblocks them in the Meet-Date-Party social app.",
                    confirmLabel: "Unblock",
                  }))
                )
                  return;
                try {
                  await remove("/users/" + p.id + "/block");
                  await reload();
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              Unblock
            </button>
          </div>
        ))
      ) : (
        <p className="muted">You haven&apos;t blocked anyone.</p>
      )}
      </div>
        </div>
        <div className="safety-stack">
        <div className="form-panel">
          <h2>Report a concern</h2>
          <p>
            Only moderators see reports.{" "}
            <a href="/safety#report">How reporting works</a>
          </p>
          {!user && people.length === 0 && (
            <p>
              To report someone, open their profile in Discover and choose
              Report. People you match with are also listed here.
            </p>
          )}
          <form
            hidden={!user && people.length === 0}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                const d = await post("/users/" + f.get("user") + "/report", {
                  reason: f.get("reason"),
                  category: f.get("category"),
                });
                setMessage(d.message);
                setError("");
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            <label>
              Who is it about?
              <select
                key={people.length}
                name="user"
                defaultValue={user || ""}
                required
              >
                <option value="">Choose a person</option>
                {user && !people.some((m) => m.peer_id === user) && (
                  <option value={user}>The person you were viewing</option>
                )}
                {people.map((m) => (
                  <option key={m.peer_id} value={m.peer_id}>
                    {m.profile.name}, {m.profile.age}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select name="category" defaultValue="other" required>
                {REPORT_CATEGORIES.map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              What happened?
              <textarea name="reason" minLength={5} maxLength={1500} required />
            </label>
            <button>Submit report</button>
          </form>
          {user && (
            <button className="outline" onClick={() => setConfirm(true)}>
              Block this member
            </button>
          )}
        </div>
          <VerificationPanel me={me!} />
          <DatePlans matches={matchList?.items || []} />
        </div>
      </div>
      {confirm && (
        <Confirm
          title="Block this member?"
          text="This ends your match and prevents further communication."
          onCancel={() => setConfirm(false)}
          onConfirm={async () => {
            try {
              await post("/users/" + user + "/block");
              setConfirm(false);
              setMessage("Member blocked.");
              await reload();
            } catch (e: any) {
              setError(e.message);
              setConfirm(false);
            }
          }}
        />
      )}
    </>
  );
}
function Account() {
  const { me } = useApp();
  const accountRouter = useNextRouter();
  const [error, setError] = useState(""),
    [confirm, setConfirm] = useState(false),
    [pw, setPw] = useState("");
  return (
    <>
      <Heading title="Dating account" />
      <div className="form-panel">
        <p>{me!.email}</p>
        <p>Email {me!.email_verified ? "verified" : "awaiting verification"}</p>
        <h2>Delete dating profile</h2>
        <p>
          This hides your dating profile and ends your matches. Your
          Meet-Date-Party account remains available. Some records are retained
          for safety and billing obligations.
        </p>
        <label>
          Type DELETE to confirm
          <input
            type="text"
            autoComplete="off"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
        </label>
        <ErrorNote error={error} />
        <button
          className="danger"
          disabled={pw !== "DELETE"}
          onClick={() => setConfirm(true)}
        >
          Delete dating profile
        </button>
      </div>
      {confirm && (
        <Confirm
          title="Delete your dating profile?"
          text="Your dating profile is hidden right away and permanently deleted after 30 days (photos, matches, likes, date of birth; messages you sent show as 'Message deleted'). You can restore it from the dating page until then. Your Meet-Date-Party account remains available."
          onCancel={() => setConfirm(false)}
          onConfirm={async () => {
            try {
              await remove("/account", { confirmation: "DELETE" });
              accountRouter.push("/settings");
            } catch (e: any) {
              setError(e.message);
              setConfirm(false);
            }
          }}
        />
      )}
    </>
  );
}
function PhotoReview({
  photos,
  onChange,
}: {
  photos: any[];
  onChange: () => Promise<void>;
}) {
  const [selected, setSelected] = useState<any>(null),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  return (
    <>
      <h2>Photo moderation</h2>
      <ErrorNote error={error} />
      {photos.length ? (
        <div className="photo-review-grid">
          {photos.map((p) => (
            <div className="photo-review" key={p.id}>
              <img
                src={"/api/dating/v1/media/" + p.id}
                alt={p.name + " pending profile photo"}
              />
              <strong>{p.name}</strong>
              <button
                className="outline"
                onClick={() => {
                  setSelected(p);
                  setReason("");
                }}
              >
                Review photo
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No photos awaiting review.</p>
      )}
      {selected && (
        <DatingDialog label="Review photo" onClose={() => setSelected(null)}>
          <ErrorNote error={error} />
          <h2>Review {selected.name}&apos;s photo</h2>
          <img
            className="review-preview"
            src={"/api/v1/media/" + selected.id}
            alt="Photo awaiting decision"
          />
          <label>
            Moderation reason
            <textarea
              value={reason}
              minLength={5}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {["approved", "rejected"].map((status) => (
            <button
              key={status}
              disabled={reason.trim().length < 5}
              onClick={async () => {
                try {
                  await patch("/admin/photos/" + selected.id, {
                    status,
                    reason,
                  });
                  setSelected(null);
                  await onChange();
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              {status === "approved" ? "Approve photo" : "Reject photo"}
            </button>
          ))}
          <button className="outline" onClick={() => setSelected(null)}>
            Cancel
          </button>
        </DatingDialog>
      )}
    </>
  );
}
function Admin() {
  const { me } = useApp();
  const [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<any>(null),
    [reason, setReason] = useState(""),
    [debouncedSearch, setDebouncedSearch] = useState("");
  // CODE-006: debounce search so each keystroke does not refetch.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const isAdmin = me?.role === "admin";
  // CODE-006: only request admin data once the role is confirmed.
  const {
    data,
    error: loadError,
    loading,
    reload,
  } = useLoad(
    isAdmin
      ? "/admin/overview?search=" + encodeURIComponent(debouncedSearch)
      : null,
  );
  if (!isAdmin)
    return (
      <Empty title="Private area" text="Administrator access is required." />
    );
  return (
    <>
      <Heading title="Dating moderation" sub="Reports, photos and verification requests from dating." />
      <ErrorNote error={error} />
      <LoadError error={loadError} onRetry={reload} />
      {loading && !loadError && <ListSkeleton rows={5} />}
      {data && (
        <>
          <div className="stats">
            {Object.entries(data.stats).map(([k, v]) => (
              <div key={k}>
                <strong>{String(v)}</strong>
                <span>{k}</span>
              </div>
            ))}
          </div>
          <label>
            Search members
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <div
            className="table-wrap"
            role="region"
            tabIndex={0}
            aria-label="Members"
          >
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {!data.users.length && (
                  <tr>
                    <td colSpan={4}>No members found.</td>
                  </tr>
                )}
                {data.users.map((u: any) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>{u.status}</td>
                    <td>
                      {u.role !== "admin" && u.status !== "deleted" && (
                        <button
                          className="text-button"
                          onClick={() => setSelected(u)}
                        >
                          {u.status === "active" ? "Suspend" : "Restore"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Reports & moderation</h2>
          {!data.reports.length && <p className="muted">No reports.</p>}
          {data.reports.map((r: any) => (
            <div className="notification" key={r.id}>
              <div>
                <strong>{r.reason}</strong>
                <p>
                  {r.category ? r.category.replaceAll("_", " ") + " · " : ""}
                  Member {r.target_id} · {r.status}
                </p>
              </div>
              {["reviewed", "dismissed"].map((status) => (
                <button
                  className="text-button"
                  key={status}
                  onClick={async () => {
                    try {
                      setError("");
                      await patch("/admin/reports/" + r.id, { status });
                      await reload();
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : "Could not update this report.",
                      );
                    }
                  }}
                >
                  {status}
                </button>
              ))}
            </div>
          ))}
          <PhotoReview photos={data.pendingPhotos || []} onChange={reload} />
          <VerificationReview
            items={data.pendingVerifications || []}
            onChange={reload}
          />
          <h2>Subscriptions</h2>
          {!data.subscriptions.length && (
            <p className="muted">No subscriptions.</p>
          )}
          {data.subscriptions.map((s: any) => (
            <p key={s.id}>
              {s.user_id} · {s.plan} · {s.status}
            </p>
          ))}
          <h2>Audit log</h2>
          {!data.audit.length && <p className="muted">No audit entries.</p>}
          {data.audit.map((a: any) => (
            <p className="audit" key={a.id}>
              {new Date(a.created_at).toLocaleString("en-GB")} · {a.action} ·{" "}
              {a.actor_id}
            </p>
          ))}
        </>
      )}
      {selected && (
        <DatingDialog label="Moderate member" onClose={() => setSelected(null)}>
          <ErrorNote error={error} />
          <h2>
            {selected.status === "active" ? "Suspend" : "Restore"}{" "}
            {selected.name}
          </h2>
          <label>
            Reason
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <button
            disabled={reason.trim().length < 5}
            onClick={async () => {
              try {
                await post("/admin/users/" + selected.id + "/status", {
                  status: selected.status === "active" ? "suspended" : "active",
                  reason,
                });
                setSelected(null);
                setReason("");
                await reload();
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            Apply action
          </button>
          <button className="outline" onClick={() => setSelected(null)}>
            Cancel
          </button>
        </DatingDialog>
      )}
    </>
  );
}
function DatingDialog({
  label,
  onClose,
  match,
  children,
}: {
  label: string;
  onClose: () => void;
  match?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={match ? "match-modal" : "modal"}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <button
        type="button"
        className="dialog-close"
        aria-label="Close"
        onClick={onClose}
      >
        <X size={20} />
      </button>
      {children}
    </dialog>
  );
}

function AccessibilitySupport() {
  const loc = useLocation();
  useEffect(() => {
    const main = document.getElementById("main-content");
    if (main) {
      main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    }
  }, [loc.pathname]);
  return (
    <a className="dating-skip-link" href="#main-content">
      Skip to main content
    </a>
  );
}
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="auth-page">
        <h1>Something went wrong.</h1>
        <p>Refresh to reconnect to Meet-Date-Party.</p>
        <button onClick={() => location.reload()}>Try again</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
function SharedAccountRedirect({ signup = false }: { signup?: boolean }) {
  const router = useNextRouter();
  useEffect(() => {
    router.replace(
      (signup ? "/register" : "/login") +
        "?next=" +
        encodeURIComponent("/dating"),
    );
  }, [router, signup]);
  return <p>Opening sign-in…</p>;
}
function Enrollment({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="dating-enroll dating-enroll--new">
      <DatingDuoArt />
      <div>
      <h1>Set up your dating profile</h1>
      <p>
        Dating is separate from your social profile, and nobody sees you here
        until you finish it. Confirm your date of birth to start.
      </p>
      <ul className="dating-enroll__facts">
        <li>
          <Shield size={18} aria-hidden="true" /> Your birthday stays private.
          Only your age is shown.
        </li>
        <li>
          <MapPin size={18} aria-hidden="true" /> People see a rounded
          distance, never where you are.
        </li>
        <li>
          <Heart size={18} aria-hidden="true" /> You can chat only when you
          both like each other.
        </li>
      </ul>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await post("/unified/enroll", {
              dob: new FormData(e.currentTarget).get("dob"),
            });
            onDone();
          } catch (e: any) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Date of birth
          <input
            name="dob"
            type="date"
            required
            max={new Date(new Date().setFullYear(new Date().getFullYear() - 18))
              .toISOString()
              .slice(0, 10)}
          />
        </label>
        <button disabled={busy}>
          {busy ? "Connecting…" : "Create dating profile"}
        </button>
      </form>
      {/* The safety center and membership pages need a dating profile; these two do not. */}
      <p>
        Read first: <a href="/safety">how we keep dating safe</a> ·{" "}
        <a href="/pricing">plans and prices</a>
      </p>
      {error && (
        <p className="dating-error" role="alert">
          {error}
        </p>
      )}
      </div>
    </div>
  );
}
export default function DatingApp({ socialUser }: { socialUser: SocialUser }) {
  const [ready, setReady] = useState(false),
    [enroll, setEnroll] = useState(false),
    [pending, setPending] = useState<string | null>(null),
    [error, setError] = useState("");
  const bootstrap = useCallback(async () => {
    try {
      const d = await api("/unified/me");
      setEnroll(d.enrollmentRequired);
      setPending(d.pendingDeletion?.scheduledFor ?? null);
      setReady(true);
      setError("");
    } catch (e: any) {
      setError(e.message);
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);
  return (
    <SocialContext.Provider value={socialUser}>
      <ErrorBoundary>
        {!ready || error || enroll || pending ? (
          <SocialShell user={socialUser} activeRoute="/dating/discover">
            {!ready ? (
              <div className="dating-loading">
                <ProfileCardSkeleton label="Loading your connections" />
              </div>
            ) : error ? (
              <div className="dating-enroll" role="alert">
                <h1>Dating could not open</h1>
                <p>{error}</p>
                <button onClick={() => void bootstrap()}>Try again</button>
              </div>
            ) : pending ? (
              <div className="dating-enroll" role="status">
                <h1>Your dating profile is hidden</h1>
                Your dating profile is scheduled for deletion on{" "}
                {new Date(pending).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
                . It is hidden until then.
                <p>
                  <button
                    onClick={async () => {
                      try {
                        await post("/unified/restore", {});
                        await bootstrap();
                      } catch (e: any) {
                        setError(e.message);
                      }
                    }}
                  >
                    Restore my dating profile
                  </button>
                </p>
              </div>
            ) : (
              <Enrollment onDone={() => void bootstrap()} />
            )}
          </SocialShell>
        ) : (
          <BrowserRouter basename="/dating">
            <AccessibilitySupport />
            <App />
          </BrowserRouter>
        )}
      </ErrorBoundary>
    </SocialContext.Provider>
  );
}
