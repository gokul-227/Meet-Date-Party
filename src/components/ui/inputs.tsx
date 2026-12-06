import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx } from "./cx";
import { FormField } from "./form-field";

type FieldProps = { label: ReactNode; hint?: ReactNode; error?: ReactNode; className?: string };

/** Labelled text input with hint and error wiring (wraps FormField). */
export function Input({ label, hint, error, className, required, ...input }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FormField label={label} hint={hint} error={error} required={required} className={className}>
      {(p) => <input className="ui-input" required={required} {...p} {...input} />}
    </FormField>
  );
}

/** Labelled multi-line input. */
export function Textarea({ label, hint, error, className, required, ...input }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FormField label={label} hint={hint} error={error} required={required} className={className}>
      {(p) => <textarea className="ui-input ui-input--area" required={required} {...p} {...input} />}
    </FormField>
  );
}

/** Labelled native select (native keeps mobile pickers and keyboard behaviour). */
export function Select({
  label,
  hint,
  error,
  className,
  required,
  children,
  ...input
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FormField label={label} hint={hint} error={error} required={required} className={className}>
      {(p) => (
        <select className="ui-input ui-select" required={required} {...p} {...input}>
          {children}
        </select>
      )}
    </FormField>
  );
}

/** Checkbox styled as an on/off switch (role="switch"), label on the left. */
export function Switch({
  label,
  hint,
  className,
  ...input
}: { label: ReactNode; hint?: ReactNode; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role">) {
  return (
    <label className={cx("ui-switch", className)}>
      <span className="ui-check__text">
        <span>{label}</span>
        {hint && <span className="ui-check__hint">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="ui-switch__input" {...input} />
      <span className="ui-switch__track" aria-hidden="true" />
    </label>
  );
}
