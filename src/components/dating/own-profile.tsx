"use client";
// /dating/profile: the member's own dating profile exactly as Discover shows it, whether people can see it now,
// and what would make it easier to say hello to. Each missing thing opens the edit page at its section.
import {
  Check,
  Eye,
  EyeOff,
  Hourglass,
  Pencil,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { Profile } from "./api";
import { useApp } from "./context";
import { LinkButton, Note, PageHead } from "./parts";
import { PhotoCard, ProfileDetails } from "./profile-view";
import { PUBLISH_ASKED } from "./profile-setup";
import "@/app/dating-own-profile.css";

type Status = {
  tone: "success" | "info" | "warning";
  icon: React.ReactNode;
  text: React.ReactNode;
};

/** Whether people can find this profile right now, and the one thing to do if they can't. */
export function profileStatus(p: Profile): Status {
  if (p.complete && p.visible !== false)
    return {
      tone: "success",
      icon: <Eye size={18} aria-hidden="true" />,
      text: "You're in Discover. People near you can see this profile.",
    };
  if (p.complete)
    return {
      tone: "warning",
      icon: <EyeOff size={18} aria-hidden="true" />,
      text: (
        <>
          Hidden from Discover. <Link to="/settings">Show me in Discover</Link>
        </>
      ),
    };
  if (
    (p.onboarding_step ?? 0) >= PUBLISH_ASKED &&
    p.photos?.some((x) => x.moderation_status === "pending")
  )
    return {
      tone: "info",
      icon: <Hourglass size={18} aria-hidden="true" />,
      text: "Your photo is being checked. You go into Discover as soon as it's approved.",
    };
  return {
    tone: "warning",
    icon: <EyeOff size={18} aria-hidden="true" />,
    text: (
      <>
        Not in Discover yet. <Link to="/onboarding">Finish your profile</Link>
      </>
    ),
  };
}

/** Things that help people say hello; each links to the section that changes it. */
export function profileTips(p: Profile) {
  const photos = p.photos?.length ?? 0;
  const prompts = (p.prompts || []).filter((x: { answer?: string }) =>
    x?.answer?.trim(),
  ).length;
  return [
    {
      done: photos >= 3,
      label: "Photos",
      note: `${photos} added · 3 or more help people say hello`,
      to: "/profile/edit#dps-photos",
    },
    {
      done: (p.bio?.trim().length ?? 0) >= 40,
      label: "About you",
      note: p.bio?.trim() ? "A few lines about you" : "Not written yet",
      to: "/profile/edit#dps-about",
    },
    {
      done: (p.interests?.length ?? 0) >= 3,
      label: "Interests",
      note: `${p.interests?.length ?? 0} chosen`,
      to: "/profile/edit#dps-about",
    },
    {
      done: prompts > 0,
      label: "Prompts",
      note: prompts
        ? `${prompts} answered`
        : "Answer one to start a conversation",
      to: "/profile/edit#dps-about",
    },
    {
      done: Boolean(p.verified),
      label: "Photo verification",
      note: p.verified ? "Verified" : "Ask our team in the Safety center",
      to: "/safety",
    },
  ];
}

export function OwnProfile() {
  const { me } = useApp();
  const p = me!;
  const status = profileStatus(p);
  const tips = profileTips(p);
  const todo = tips.filter((t) => !t.done);
  return (
    <div className="dop">
      <PageHead
        title="Your dating profile"
        sub="This is how people see you in Discover."
      >
        <LinkButton
          to="/profile/edit"
          variant="primary"
          icon={<Pencil size={18} aria-hidden="true" />}
        >
          Edit profile
        </LinkButton>
      </PageHead>
      <Note tone={status.tone} className="dop-status">
        {status.icon} <span>{status.text}</span>
      </Note>
      <div className="dop-grid">
        <div className="dop-card">
          <PhotoCard p={p} />
        </div>
        <div className="dop-side">
          <ProfileDetails p={p} own title="About you" />
          <section className="dt-card dop-tips" aria-labelledby="dop-tips-h">
            <h2 id="dop-tips-h">
              {todo.length
                ? "Make it easier to say hello"
                : "Your profile has everything"}
            </h2>
            <p className="dt-muted">
              {tips.length - todo.length} of {tips.length} done
            </p>
            <ul>
              {tips.map((t) => (
                <li key={t.label} data-done={t.done || undefined}>
                  <span className="dop-check" aria-hidden="true">
                    {t.done ? <Check size={14} /> : null}
                  </span>
                  {t.done ? (
                    <span>
                      <b>{t.label}</b>
                      <small>{t.note}</small>
                    </span>
                  ) : (
                    <Link to={t.to}>
                      <b>{t.label}</b>
                      <small>{t.note}</small>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <LinkButton
              to="/safety"
              variant="ghost"
              icon={<ShieldCheck size={18} aria-hidden="true" />}
            >
              Safety center
            </LinkButton>
          </section>
        </div>
      </div>
    </div>
  );
}
