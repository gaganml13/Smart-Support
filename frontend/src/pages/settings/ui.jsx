// Small pieces shared by the Settings tabs
import { useCallback, useEffect, useState } from 'react';
import LoadError from '../../components/ui/LoadError';

export const Badge = ({ tone = 'bg-surface-container-high text-on-surface-variant', children }) => (
  <span className={`rounded-full px-2.5 py-0.5 font-label-sm text-label-sm ${tone}`}>{children}</span>
);

export const WARN_TONE = 'bg-warning-container text-on-warning-container';
export const CRIT_TONE = 'bg-critical-container text-on-critical-container';
export const OK_TONE = 'bg-success-container text-on-success-container';

export function Skeleton({ rows = 3 }) {
  return (
    <div className="flex flex-col gap-space-sm p-space-lg" aria-label="Loading">
      {Array.from({ length: rows }, (_, n) => (
        <div key={n} className="h-10 animate-pulse rounded-lg bg-surface-container-low" />
      ))}
    </div>
  );
}

export function Section({ title, count, hint, actions, children }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-space-md px-space-lg pt-space-lg">
        <div>
          <h2 className="flex items-center gap-space-sm font-label-md text-label-md text-on-surface">
            {title}
            {count !== undefined && <Badge>{count}</Badge>}
          </h2>
          {hint && <p className="mt-0.5 font-body-sm text-body-sm text-secondary">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-primary-container' : 'bg-line-strong'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
    </button>
  );
}

export function Label({ text, hint, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-label-sm text-label-sm text-on-surface">{text}</span>
      {children}
      {hint && <span className="font-body-sm text-body-sm text-secondary">{hint}</span>}
    </label>
  );
}

/** Checkbox row used for permissions, teams and categories */
export function Check({ checked, onChange, label, description, disabled }) {
  return (
    <label className={`flex items-start gap-space-sm rounded-lg px-space-sm py-1.5 ${disabled ? 'opacity-60' : 'cursor-pointer hover:bg-surface-container-low'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-[#4f46e5]" />
      <span className="min-w-0">
        <span className="block font-label-sm text-label-sm text-on-surface">{label}</span>
        {description && <span className="block font-body-sm text-body-sm text-secondary">{description}</span>}
      </span>
    </label>
  );
}

/** Loads data once (and on demand); `failed` drives <LoadError>. */
export function useLoad(fetcher) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      setData(await fetcher());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [fetcher]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, setData, failed, reload: load };
}

export const ErrorBlock = ({ failed, onRetry, what }) => failed && <LoadError message={`Couldn’t load ${what}.`} onRetry={onRetry} />;

export const idOf = (v) => (v && typeof v === 'object' ? v._id : v);
