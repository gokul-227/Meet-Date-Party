// One title band for the main member screens (settings, notifications, membership, dating lists).
// Party gradient per place, the page's photo fading in on the right, one optional action.
import type { ReactNode } from "react";
import { HeadArt, type HeadArtName } from "@/components/artwork/head-art";
import "./title-band.css";

/** sunset: pink to orange · dusk: violet to pink · night: blue to violet · lagoon: teal to blue. */
export type BandTone = "sunset" | "dusk" | "night" | "lagoon";

export function TitleBand({
  title,
  sub,
  tone = "sunset",
  art,
  action,
  back,
}: {
  title: string;
  /** Only what the title does not already say (who is signed in, a count, a status). */
  sub?: ReactNode;
  tone?: BandTone;
  art?: HeadArtName;
  /** One action, drawn as a white pill. */
  action?: ReactNode;
  /** A back link, drawn as a round button before the title. */
  back?: ReactNode;
}) {
  return (
    <header className={`tband tband--${tone}${art ? " tband--art" : ""}`}>
      {back && <div className="tband__back">{back}</div>}
      <div className="tband__text">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action && <div className="tband__action">{action}</div>}
      {art && (
        <span className="tband__art" aria-hidden="true">
          <HeadArt name={art} priority />
        </span>
      )}
    </header>
  );
}
