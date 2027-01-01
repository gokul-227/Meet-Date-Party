"use client";
// Discover: the card deck, the open profile beside it, quick filters, and the single profile page.
import React, { useCallback, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ChevronDown,
  Heart,
  RotateCcw,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { Button, Modal, Skeleton, useToast } from "@/components/ui";
import { post, type Profile } from "./api";
import { profileChecklist, useApp, useLoad } from "./context";
import { filterSummary } from "./options";
import {
  Checklist,
  Empty,
  Face,
  LinkButton,
  LoadError,
  MatchStrip,
  Note,
  PageHead,
  SafetyCard,
} from "./parts";
import { PreferencesForm } from "./preferences";
import { PhotoCard, ProfileDetails } from "./profile-view";
import { SwipeDeck, type SwipeKind } from "./swipe-deck";

export function FiltersDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved?: () => void;
}) {
  const toast = useToast();
  return (
    <Modal open onClose={onClose} title="Who you see">
      <PreferencesForm
        compact
        onSaved={() => {
          toast("Filters saved.", "success");
          onSaved?.();
          onClose();
        }}
        onCancel={onClose}
      />
    </Modal>
  );
}
/** Enhanced interest is a paid feature: say so before the card moves. */
export function InterestDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      open
      onClose={onClose}
      title="Enhanced interest"
      footer={
        <>
          <Button onClick={onClose}>Not now</Button>
          <LinkButton to="/plans" variant="primary">
            See plans
          </LinkButton>
        </>
      }
    >
      <p className="dt-dialog-text">
        Enhanced interest is a stronger way to say you like someone. It comes
        with the paid plans. A normal like is always free.
      </p>
    </Modal>
  );
}
export function MatchDialog({
  match,
  person,
  onClose,
}: {
  match: { conversationId: string };
  person: Profile;
  onClose: () => void;
}) {
  const { me } = useApp();
  return (
    <Modal open onClose={onClose} title="It is a match">
      <div className="dt-matched">
        <div className="dt-matched__faces" aria-hidden="true">
          <Face p={me} size={96} />
          <Face p={person} size={96} />
        </div>
        <p>
          You and {person.name} like each other. Say hello within 72 hours to
          keep the match.
        </p>
        <LinkButton
          to={"/messages/" + match.conversationId}
          variant="primary"
          block
        >
          Say hello
        </LinkButton>
        <Button variant="secondary" block onClick={onClose}>
          Keep looking
        </Button>
      </div>
    </Modal>
  );
}

/** The deck is empty. Say the real reason first: an unfinished or hidden profile cannot see anyone. */
function DeckEmpty({
  onFilters,
  onRewind,
  busy,
}: {
  onFilters: () => void;
  onRewind?: () => void;
  busy: boolean;
}) {
  const { me } = useApp();
  const todo = profileChecklist(me!).filter((x) => !x.done);
  if (!me!.complete)
    return (
      <Empty
        art="heart"
        title="Finish your profile to meet people"
        text={
          todo.length
            ? `${todo.length} ${todo.length === 1 ? "step is" : "steps are"} left. Then you can see others and they can see you.`
            : "Everything is ready. Go to the last step to join."
        }
        link="/onboarding"
        linkLabel="Finish your profile"
      />
    );
  if (!me!.visible)
    return (
      <Empty
        art="lock"
        title="Your profile is paused"
        text="While you are hidden, you do not see other people either. Turn your profile back on to keep looking."
        link="/settings"
        linkLabel="Open settings"
      />
    );
  if (!me!.location_consent || me!.latitude === null)
    return (
      <Empty
        art="place"
        title="Share your area to see people"
        text="We show people near you. Your exact place is never shown."
        link="/profile/edit"
        linkLabel="Add your area"
      />
    );
  const f = filterSummary(me!.preferences);
  return (
    <Empty
      art="people"
      title="You have seen everyone for now"
      text={
        <>
          No one new fits your filters: {f.who.toLowerCase()}, aged {f.age},{" "}
          {f.distance.toLowerCase()}
          {f.goals && <>, looking for: {f.goals.toLowerCase()}</>}. Try wider filters or come back later.
        </>
      }
    >
      <Button
        variant="primary"
        icon={<SlidersHorizontal size={16} />}
        onClick={onFilters}
      >
        Change filters
      </Button>
      {onRewind && (
        <Button
          icon={<RotateCcw size={16} />}
          onClick={onRewind}
          disabled={busy}
        >
          Undo last pass
        </Button>
      )}
    </Empty>
  );
}

export function Discover() {
  const { me } = useApp();
  const { data, error, reload } = useLoad<{ items: Profile[] }>("/discovery");
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [match, setMatch] = useState<{
      conversationId: string;
      person: Profile;
    } | null>(null),
    [rewound, setRewound] = useState<Profile | null>(null),
    /** What the last tap did, said in words under the deck (with Undo after a pass). */
    [last, setLast] = useState<{ kind: SwipeKind | "back"; name: string } | null>(null),
    [lastPass, setLastPass] = useState(false),
    [filters, setFilters] = useState(false),
    [locked, setLocked] = useState(false);
  const items = data?.items || [];
  const queue = rewound
    ? [rewound, ...items.filter((x) => x.id !== rewound.id)]
    : items;
  const top = queue[0];
  async function act(kind: SwipeKind, p: Profile, extra: unknown = {}) {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const d = await post(`/discovery/${p.id}/${kind}`, extra);
      if (d.matched) setMatch({ conversationId: d.conversationId, person: p });
      setLastPass(kind === "pass");
      setLast({ kind, name: p.name });
      if (rewound?.id === p.id) setRewound(null);
      await reload();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function rewind() {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const d = await post("/discovery/rewind");
      setLastPass(false);
      if (d.profile) setRewound(d.profile);
      setLast(d.profile ? { kind: "back", name: d.profile.name } : null);
      await reload();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  const openLocked = useCallback(() => setLocked(true), []);
  return (
    <div className={"dt-discover" + (top ? " has-deck" : "")}>
      <div className="dt-discover__deck">
        <PageHead title="Discover">
          <Button
            icon={<SlidersHorizontal size={16} />}
            onClick={() => setFilters(true)}
          >
            Filters
          </Button>
        </PageHead>
        <Note tone="error">{err}</Note>
        {last && (
          <p className="dt-lastact" role="status">
            {last.kind === "pass" ? (
              <X size={16} aria-hidden="true" />
            ) : last.kind === "back" ? (
              <RotateCcw size={16} aria-hidden="true" />
            ) : (
              <Heart size={16} aria-hidden="true" fill="currentColor" />
            )}
            <span>
              {last.kind === "pass"
                ? `You passed on ${last.name}.`
                : last.kind === "back"
                  ? `${last.name} is back on top.`
                  : `You liked ${last.name}. If ${last.name} likes you too, it's a match.`}
            </span>
            {last.kind === "pass" && lastPass && (
              <button type="button" className="dt-link" onClick={() => void rewind()} disabled={busy}>
                Undo
              </button>
            )}
            {(last.kind === "like" || last.kind === "interest") && (
              <LinkButton to="/likes" variant="ghost" className="dt-lastact__link">
                Your likes
              </LinkButton>
            )}
          </p>
        )}
        {error && !data ? (
          <LoadError error={error} onRetry={reload} />
        ) : !data ? (
          <div
            className="dt-deck"
            role="status"
            aria-busy="true"
            aria-label="Finding people"
          >
            <div className="dt-deck__stack dt-deck__stack--loading">
              <Skeleton height="100%" style={{ borderRadius: 0 }} />
            </div>
          </div>
        ) : top ? (
          <SwipeDeck
            profiles={queue}
            busy={busy}
            canRewind={lastPass}
            canInterest={Boolean(me!.can_interest)}
            keyboardEnabled={!match}
            onAction={(kind, p) => act(kind, p)}
            onLocked={openLocked}
            onRewind={rewind}
            renderCard={(p) => (
              <PhotoCard p={p} fill>
                <button
                  type="button"
                  className="dt-photo__more"
                  onClick={() =>
                    document
                      .getElementById("dt-about")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                >
                  <ChevronDown size={18} aria-hidden="true" /> More about{" "}
                  {p.name}
                </button>
              </PhotoCard>
            )}
          />
        ) : (
          <div className="dt-card dt-deck-empty">
            <DeckEmpty
              onFilters={() => setFilters(true)}
              onRewind={lastPass ? rewind : undefined}
              busy={busy}
            />
          </div>
        )}
      </div>
      <div className="dt-discover__side" id="dt-about">
        {top && (
          <ProfileDetails
            key={top.id}
            p={top}
            onReact={(target, comment) =>
              act("like", top, { target, ...(comment ? { comment } : {}) })
            }
            safety={() => {
              if (rewound?.id === top.id) setRewound(null);
              void reload();
            }}
          />
        )}
        {data && !top && !me!.complete && (
          <Checklist linkTo={(step) => "/onboarding?step=" + step} />
        )}
        <MatchStrip />
        <SafetyCard />
        {top && (
          <p className="dt-keys">
            Keyboard: <kbd>←</kbd> pass, <kbd>→</kbd> like, <kbd>↑</kbd>{" "}
            interest, <kbd>Backspace</kbd> undo
          </p>
        )}
      </div>
      {match && (
        <MatchDialog
          match={match}
          person={match.person}
          onClose={() => setMatch(null)}
        />
      )}
      {filters && (
        <FiltersDialog
          onClose={() => setFilters(false)}
          onSaved={() => void reload()}
        />
      )}
      {locked && <InterestDialog onClose={() => setLocked(false)} />}
    </div>
  );
}

/** One person's full profile (/people/:id). */
export function Person() {
  const { id } = useParams();
  /** Opened from "You liked": the answer is already given, so there is nothing to press. */
  const answered = Boolean(useLocation().state?.answered);
  const { me } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const {
    data: p,
    error,
    status,
    loading,
    reload,
  } = useLoad<Profile>("/discovery/" + id);
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [match, setMatch] = useState<{ conversationId: string } | null>(null),
    [locked, setLocked] = useState(false);
  async function act(kind: SwipeKind, extra: unknown = {}) {
    if (!p) return;
    if (kind === "interest" && !me!.can_interest) return setLocked(true);
    setBusy(true);
    setErr("");
    try {
      const d = await post(`/discovery/${p.id}/${kind}`, extra);
      if (d.matched) setMatch(d);
      else {
        toast(
          kind === "pass"
            ? `You passed on ${p.name}.`
            : `${p.name} will see that someone liked them.`,
          "success",
        );
        nav("/discover");
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (error && !p)
    return (
      <>
        <PageHead title="Profile" back="/discover" />
        {status === 404 || status === 400 ? (
          <div className="dt-card">
            <Empty
              title="This profile is not available"
              text="They may be a match already, outside your filters, or no longer on dating."
              link="/discover"
            >
              <LinkButton to="/matches">See your matches</LinkButton>
            </Empty>
          </div>
        ) : (
          <LoadError error={error} onRetry={reload} />
        )}
      </>
    );
  return (
    <div className="dt-person">
      <PageHead title={p ? p.name : "Profile"} back="/discover" />
      <Note tone="error">{err}</Note>
      <div className="dt-person__grid">
        <div className="dt-person__photo">
          {loading || !p ? (
            <div
              className="dt-card"
              role="status"
              aria-busy="true"
              aria-label="Loading profile"
            >
              <Skeleton height="auto" style={{ aspectRatio: "4 / 5" }} />
            </div>
          ) : (
            <>
              <div className="dt-card dt-card--flush">
                <PhotoCard key={p.id} p={p} />
              </div>
              {!answered && (
                <div
                  className="dt-deck__actions"
                  role="toolbar"
                  aria-label="Respond to profile"
                >
                  <button
                    type="button"
                    className="dt-act"
                    disabled={busy}
                    onClick={() => act("pass")}
                  >
                    <X size={22} /> Pass
                  </button>
                  <button
                    type="button"
                    className="dt-act dt-act--interest"
                    disabled={busy}
                    onClick={() => act("interest")}
                  >
                    <Star size={20} /> Interest
                  </button>
                  <button
                    type="button"
                    className="dt-act dt-act--like"
                    disabled={busy}
                    onClick={() => act("like")}
                  >
                    <Heart size={20} fill="currentColor" /> Like
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        <div className="dt-stack">
          {p ? (
            <ProfileDetails
              p={p}
              onReact={
                answered
                  ? undefined
                  : (target, comment) =>
                      act("like", { target, ...(comment ? { comment } : {}) })
              }
              safety={() => nav("/discover")}
            />
          ) : (
            <div className="dt-card dt-stack">
              <Skeleton width="40%" height={20} />
              <Skeleton />
              <Skeleton width="80%" />
            </div>
          )}
          <SafetyCard />
        </div>
      </div>
      {match && p && (
        <MatchDialog
          match={match}
          person={p}
          onClose={() => nav("/discover")}
        />
      )}
      {locked && <InterestDialog onClose={() => setLocked(false)} />}
    </div>
  );
}
