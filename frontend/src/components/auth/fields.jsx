import { useId, useState } from 'react';
import Icon from '../ui/Icon';

export function FormError({ message }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-space-sm rounded-lg border border-critical-line bg-critical-container px-space-md py-space-sm font-body-sm text-body-sm text-on-critical-container"
    >
      <Icon name="error" size={18} className="mt-px shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-label-sm text-label-sm text-on-surface">{label}</span>
      {children}
    </label>
  );
}

/** Password input with a show/hide toggle (kept outside the <label> so it isn't part of the field's name). */
export function PasswordField({ label, value, onChange, autoComplete }) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-label-sm text-label-sm text-on-surface">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="input pr-10"
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-secondary hover:text-on-surface"
          aria-label={`${show ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        >
          <Icon name={show ? 'visibility_off' : 'visibility'} size={18} />
        </button>
      </div>
    </div>
  );
}

export function SubmitButton({ busy, busyLabel, disabled, children }) {
  return (
    <button type="submit" className="btn-primary mt-space-sm h-10" disabled={busy || disabled}>
      {busy && <span className="h-4 w-4 rounded-full border-2 border-on-primary/40 border-t-on-primary motion-safe:animate-spin" />}
      {busy ? busyLabel : children}
    </button>
  );
}
