"use client";
// Who you want to see: used on the Preferences page and in the Filters dialog on Discover.
import { TitleBand } from "@/components/title-band/title-band";
import { useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { Link } from "react-router-dom";
import { Button, FormCheckbox, FormField, Pill } from "@/components/ui";
import { patch } from "./api";
import { useApp } from "./context";
import { GENDER_GROUPS, INTENTION_LABELS } from "./options";
import { Card, Note, SafetyCard } from "./parts";

export function AgeRange({
  min,
  max,
  onChange,
}: {
  min: number;
  max: number;
  onChange: (v: { min_age: number; max_age: number }) => void;
}) {
  const error = min > max ? "The youngest age must be lower than the oldest age." : min < 18 ? "Dating is for adults aged 18 and over." : "";
  return (
    <div className="dt-two">
      <FormField label="Youngest age" error={error || undefined}>
        {(a) => (
          <input {...a} className="ui-input" type="number" inputMode="numeric" min={18} max={100} required value={min || ""} onChange={(e) => onChange({ min_age: +e.target.value, max_age: max })} />
        )}
      </FormField>
      <FormField label="Oldest age">
        {(a) => (
          <input {...a} className="ui-input" type="number" inputMode="numeric" min={18} max={100} required value={max || ""} onChange={(e) => onChange({ min_age: min, max_age: +e.target.value })} />
        )}
      </FormField>
    </div>
  );
}
export function DistanceField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <FormField label={`Distance: up to ${value} km`}>
      {(a) => <input {...a} className="dt-range" type="range" min={1} max={500} value={value} onChange={(e) => onChange(+e.target.value)} />}
    </FormField>
  );
}
export function GenderGroups({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className="dt-fieldset">
      <legend>Show me</legend>
      <div className="dt-pills">
        {GENDER_GROUPS.map(([k, label]) => (
          <Pill
            key={k}
            active={value.includes(k)}
            icon={value.includes(k) ? <Check size={16} /> : undefined}
            onClick={() => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k])}
          >
            {label}
          </Pill>
        ))}
      </div>
      {!value.length && <span className="ui-field__error">Choose at least one.</span>}
    </fieldset>
  );
}

export function PreferencesForm({ compact, onSaved, onCancel }: { compact?: boolean; onSaved: () => void; onCancel?: () => void }) {
  const { me, reload } = useApp();
  const [p, setP] = useState({ ...me!.preferences }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const wanted: string[] = p.intentions || [];
  const people = (
    <>
      <GenderGroups value={p.genders} onChange={(genders) => setP({ ...p, genders })} />
      <AgeRange min={p.min_age} max={p.max_age} onChange={(v) => setP({ ...p, ...v })} />
      <DistanceField value={p.distance_km} onChange={(distance_km) => setP({ ...p, distance_km })} />
    </>
  );
  const intent = (
    <>
      <fieldset className="dt-fieldset">
        <legend>What they are looking for</legend>
        <p className="dt-muted">Discover shows only people looking for one of these. Choose none to see everyone.</p>
        <div className="dt-pills">
          {Object.entries(INTENTION_LABELS).map(([k, v]) => (
            <Pill
              key={k}
              active={wanted.includes(k)}
              icon={wanted.includes(k) ? <Check size={16} /> : undefined}
              onClick={() => setP({ ...p, intentions: wanted.includes(k) ? wanted.filter((x) => x !== k) : [...wanted, k] })}
            >
              {v}
            </Pill>
          ))}
        </div>
      </fieldset>
      <FormCheckbox
        label="Only show people who fit what I am looking for"
        hint="Leave this off to see more people."
        checked={Boolean(p.only_matching_intentions)}
        onChange={(e) => setP({ ...p, only_matching_intentions: e.target.checked })}
      />
    </>
  );
  return (
    <form
      className="dt-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!p.genders.length || p.min_age > p.max_age) return;
        setBusy(true);
        setError("");
        try {
          await patch("/profile/preferences", {
            min_age: p.min_age,
            max_age: p.max_age,
            distance_km: p.distance_km,
            genders: p.genders,
            intentions: wanted,
            only_matching_intentions: Boolean(p.only_matching_intentions),
          });
          await reload();
          onSaved();
        } catch (e: any) {
          setError(e.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {compact ? (
        <>
          {people}
          {intent}
        </>
      ) : (
        <>
          <Card title="People">{people}</Card>
          <Card title="Intentions">{intent}</Card>
        </>
      )}
      <Note tone="error">{error}</Note>
      <div className={compact ? "dt-actions-end" : "dt-savebar"}>
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button type="submit" variant="primary" loading={busy} disabled={!p.genders.length || p.min_age > p.max_age}>
          {compact ? "Save filters" : "Save preferences"}
        </Button>
      </div>
    </form>
  );
}
export function Preferences() {
  const [saved, setSaved] = useState(false);
  return (
    <>
      <TitleBand
        title="Preferences"
        tone="night"
        art="city"
        sub="Who you see in Discover. They also need to be looking for someone like you."
        back={<Link to="/profile" aria-label="Back to your dating profile"><ArrowLeft size={22} aria-hidden="true" /></Link>}
      />
      <div className="dt-cols">
        <div className="dt-stack">
          {saved && <Note tone="success">Preferences saved.</Note>}
          <PreferencesForm onSaved={() => setSaved(true)} />
        </div>
        <aside className="dt-aside">
          <Card title="How this works">
            <ul className="dt-list">
              <li>Both of you must fit each other&apos;s age, distance and gender choices.</li>
              <li>Distance is rounded to the nearest 5 km. Nobody sees your exact place.</li>
              <li>A wider range means more people in Discover.</li>
            </ul>
          </Card>
          <SafetyCard />
        </aside>
      </div>
    </>
  );
}
