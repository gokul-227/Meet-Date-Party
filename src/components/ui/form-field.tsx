import { useId, type ReactNode } from "react";
import { cx } from "./cx";

type ControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

/**
 * Label + control + hint + error. Pass the control as a render function so it gets the id and aria wiring:
 * `<FormField label="Email" hint="..." error={err}>{(p) => <input {...p} type="email" />}</FormField>`.
 */
export function FormField({
  label,
  hint,
  error,
  required = false,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? id + "-hint" : undefined;
  const errId = error ? id + "-err" : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cx("ui-field", error ? "ui-field--invalid" : undefined, className)}>
      <label className="ui-field__label" htmlFor={id}>
        {label}
        {required && (
          <span className="ui-field__req" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && (
        <span className="ui-field__hint" id={hintId}>
          {hint}
        </span>
      )}
      {error && (
        <span className="ui-field__error" id={errId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** Checkbox row: box on the left, label (and optional hint) on the right, whole row clickable. */
export function FormCheckbox({
  label,
  hint,
  className,
  ...input
}: { label: ReactNode; hint?: ReactNode; className?: string } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type"
>) {
  return (
    <label className={cx("ui-check", className)}>
      <input type="checkbox" {...input} />
      <span className="ui-check__text">
        <span>{label}</span>
        {hint && <span className="ui-check__hint">{hint}</span>}
      </span>
    </label>
  );
}
