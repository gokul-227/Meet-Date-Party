"use client";
// Shared frame for the "create" pages (event, outing, community): the form on the left, and on the right a live
// preview of the card other people will see plus what happens after publishing.
import "@/app/go-journey.css";
import { TitleBand } from "@/components/title-band/title-band";
import { HeadArt } from "@/components/artwork/head-art";
import { MapPin, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { aiCoverPath, eventArtPath, photoCoverPath, type CoverCategory } from "@/lib/media/covers";
import { EmptyArt, type EmptyArtName } from "@/components/artwork/empty-art";
import { CitySelector } from "./shell-widgets";

export type PreviewLine = { icon: LucideIcon; text: string };

export function CreatePage({ compact, action, title, intro, art, preview, steps, children }: {
  compact?: boolean;
  /** One action in the compact band (a white pill). */
  action?: ReactNode;
  title: string;
  intro: string;
  art: EmptyArtName;
  preview: { cover: CoverCategory; art?: boolean; image?: string; kicker: string; title: string; lines: PreviewLine[] };
  steps: string[];
  children: ReactNode;
}) {
  // The same picture the finished card gets; it stays put while the title is being typed.
  const cover = /^(https:\/\/|\/photos\/|\/covers\/|\/api\/media\/)/.test(preview.image ?? "")
    ? preview.image!
    : photoCoverPath(preview.cover, preview.kicker) ?? (preview.art ? eventArtPath : aiCoverPath)(preview.cover, preview.kicker);
  return (
    <div className="mk-page">
      {compact ? <TitleBand title={title} tone="dusk" sub={intro} action={action} /> : <header className="mk-head">
        <HeadArt name="events" priority />
        <div>
          <h1>{title}</h1>
          <p>{intro}</p>
        </div>
        <EmptyArt name={art} />
      </header>}
      <div className="mk-cols">
        <div className="mk-form">{children}</div>
        <aside className="mk-side" aria-label="Preview and tips">
          <section className="ui-card mk-preview" aria-labelledby="mk-preview-h">
            <h2 id="mk-preview-h">Preview</h2>
            <div className="mk-preview__card">
              {/* eslint-disable-next-line @next/next/no-img-element -- live preview of an address still being typed */}
              <img src={cover} alt="" width={960} height={600} />
              <div>
                <span className="mk-preview__kicker">{preview.kicker}</span>
                <strong>{preview.title}</strong>
                {preview.lines.map(({ icon: Icon, text }) => (
                  <span key={text} className="mk-preview__line">
                    <Icon size={18} aria-hidden="true" /> {text}
                  </span>
                ))}
              </div>
            </div>
          </section>
          <section className="ui-card mk-steps" aria-labelledby="mk-steps-h">
            <h2 id="mk-steps-h">What happens next</h2>
            <ol>
              {steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

/** The city a new item belongs to, changed on the spot. Works on phones, where the top bar has no city selector. */
export function CityField({ name, locked }: { name: string | undefined; locked?: boolean }) {
  return (
    <div className="mk-city">
      <span className="mk-city__label">
        <MapPin size={16} aria-hidden="true" /> City
      </span>
      {locked ? <b>{name}</b> : <CitySelector />}
      {!name && <small>Pick the city first, so people nearby can find it.</small>}
    </div>
  );
}
