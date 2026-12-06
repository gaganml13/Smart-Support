import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/ui/Icon';
import Logo from '../../components/ui/Logo';
import { useTheme } from '../../theme/ThemeContext';
import { feedbackApi, systemApi } from '../../lib/api';

// Public "contact support" form (no login). POST /feedback creates a ticket that goes through
// the same AI pipeline as email.

const ISSUE_TYPES = [
  { value: '', label: 'Select a category (optional)' },
  { value: 'Billing & payments', label: 'Billing & payments' },
  { value: 'Technical problem', label: 'Technical problem or bug' },
  { value: 'Account & login', label: 'Account & login' },
  { value: 'Shipping & delivery', label: 'Shipping & delivery' },
  { value: 'Refund request', label: 'Refund request' },
  { value: 'Feature request', label: 'Feature request or idea' },
  { value: 'Other', label: 'Something else' },
];

// Same limits as the API (backend/src/controllers/feedback.controller.js)
const LIMITS = { name: 120, email: 254, message: 5000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const YEAR = new Date().getFullYear();
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function validate(f) {
  const e = {};
  if (!f.name.trim()) e.name = 'Please tell us your name';
  else if (f.name.trim().length > LIMITS.name) e.name = `Keep it under ${LIMITS.name} characters`;
  if (!f.email.trim()) e.email = 'We need an email address to reply to';
  else if (!EMAIL_RE.test(f.email.trim())) e.email = 'That doesn’t look like an email address';
  if (!f.message.trim()) e.message = 'Please describe what happened';
  else if (f.message.trim().length < 10) e.message = 'A little more detail helps us help you (10+ characters)';
  else if (f.message.trim().length > LIMITS.message) e.message = `Please shorten your message to ${LIMITS.message} characters`;
  return e;
}

/** The API needs a subject; the form doesn't ask for one, so derive it. */
function subjectFor(f) {
  const firstLine = f.message.trim().split('\n')[0].replace(/\s+/g, ' ');
  const snippet = firstLine.length > 90 ? `${firstLine.slice(0, 87).trimEnd()}…` : firstLine;
  return (f.issueType ? `${f.issueType}: ${snippet}` : snippet).slice(0, 300);
}

function StatusPill() {
  const [state, setState] = useState('checking');
  useEffect(() => {
    let live = true;
    systemApi
      .health()
      .then(() => live && setState('ok'))
      .catch(() => live && setState('down'));
    return () => {
      live = false;
    };
  }, []);
  const meta = {
    checking: { dot: 'bg-outline', text: 'Checking status…' },
    ok: { dot: 'bg-success', text: 'All systems operational' },
    down: { dot: 'bg-warning', text: 'Support system is unreachable' },
  }[state];
  return (
    <span className="hidden items-center gap-1.5 rounded-full bg-surface-container-low px-2.5 py-1 font-label-sm text-label-sm text-on-surface-variant sm:inline-flex">
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.text}
    </span>
  );
}

function Field({ id, label, required, optional, error, hint, aside, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-space-md">
        <label htmlFor={id} className="font-label-md text-label-md text-on-surface">
          {label}
          {required && (
            <span className="ml-0.5 text-error" aria-hidden="true">
              *
            </span>
          )}
          {optional && <span className="ml-1 font-normal text-secondary">(optional)</span>}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1 font-label-sm text-label-sm text-error">
          <Icon name="error" size={14} />
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="flex items-center gap-1 font-label-sm text-label-sm text-secondary">
            <Icon name="info" size={14} />
            {hint}
          </p>
        )
      )}
    </div>
  );
}

const inputCls = (err) =>
  `input h-11 pl-10 font-body-md text-body-md ${err ? 'border-error focus:border-error' : ''}`;

function Success({ result, email, onReset }) {
  const heading = useRef(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="flex flex-col items-center gap-space-md py-space-lg text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-success-container text-on-success-container">
        <Icon name="check_circle" size={32} filled />
      </span>
      <h1 ref={heading} tabIndex={-1} className="font-headline-lg text-headline-lg text-on-surface focus:outline-none">
        Message received
      </h1>
      <p className="max-w-sm font-body-md text-body-md text-secondary">
        Thanks for getting in touch. A member of our team will reply to <span className="font-medium text-on-surface">{email}</span>.
      </p>
      <div className="rounded-xl border border-line bg-surface-container-low px-space-lg py-space-md">
        <p className="font-label-xs text-label-xs uppercase tracking-wider text-secondary">Your reference</p>
        <p className="mt-0.5 font-mono text-headline-md font-semibold text-primary">{result.ticketNumber}</p>
      </div>
      <p className="font-body-sm text-body-sm text-secondary">Mention this reference if you write to us again about the same issue.</p>
      <button type="button" onClick={onReset} className="btn-secondary mt-space-sm h-10">
        <Icon name="edit_square" size={18} />
        Send another message
      </button>
    </div>
  );
}

export default function FeedbackPage() {
  const { isDark, toggleTheme } = useTheme();
  const id = useId();
  const ids = { name: `${id}-name`, email: `${id}-email`, type: `${id}-type`, message: `${id}-message` };
  const empty = { name: '', email: '', issueType: '', message: '' };
  const [form, setForm] = useState(empty);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Contact support · SupportIQ';
    return () => {
      document.title = previous;
    };
  }, []);

  const clientErrors = validate(form);
  const errorFor = (k) => serverErrors[k] || ((touched[k] || submitted) && clientErrors[k]) || '';
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setServerErrors(({ [k]: _drop, ...rest }) => rest);
  };
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async (e) => {
    e?.preventDefault();
    if (sending) return;
    setSubmitted(true);
    setFormError('');
    if (Object.keys(clientErrors).length) {
      const first = ['name', 'email', 'message'].find((k) => clientErrors[k]);
      document.getElementById(ids[first])?.focus();
      return;
    }
    setSending(true);
    try {
      const res = await feedbackApi.submit({
        name: form.name.trim(),
        email: form.email.trim(),
        subject: subjectFor(form),
        message: form.message.trim(),
      });
      setResult({ ...res, email: form.email.trim() });
    } catch (err) {
      if (err.status === 400 && err.details) {
        setServerErrors(err.details);
        if (err.details.subject) setFormError(err.details.subject);
      } else if (err.status === 429) {
        setFormError('You’ve sent several messages in a short time. Please wait a minute and try again.');
      } else if (err.status === 0) {
        setFormError('We couldn’t reach our servers. Check your connection and try again; your message is still here.');
      } else {
        setFormError(`Something went wrong on our side (${err.message}). Please try again in a moment.`);
      }
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setForm(empty);
    setTouched({});
    setSubmitted(false);
    setServerErrors({});
    setResult(null);
  };

  const describedBy = (k) => (errorFor(k) ? `${ids[k]}-error` : undefined);
  const msgLen = form.message.trim().length;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="sticky top-0 z-10 border-b border-line bg-surface-container-lowest/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-space-md px-margin">
          <div className="flex items-center gap-space-md">
            <span className="flex items-center gap-space-sm">
              <Logo className="h-7 w-7" />
              <span className="font-headline-sm text-headline-sm text-on-surface">
                Support<span className="text-primary">IQ</span>
              </span>
            </span>
            <StatusPill />
          </div>
          <div className="flex items-center gap-space-xs">
            <button
              type="button"
              onClick={toggleTheme}
              className="btn-ghost px-2"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <Icon name={isDark ? 'light_mode' : 'dark_mode'} />
            </button>
            <Link to="/login" className="btn-ghost px-space-md">
              <Icon name="badge" size={18} />
              <span className="hidden sm:inline">Agent sign in</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 justify-center px-margin py-space-xl sm:py-12">
        <div className="w-full max-w-xl">
          <div className="card relative overflow-hidden dark:shadow-overlay">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary-fixed-dim via-primary-container to-primary-container" />
            <div className="px-space-lg pb-space-xl pt-space-xl sm:px-10">
              {result ? (
                <Success result={result} email={result.email} onReset={reset} />
              ) : (
                <form
                  onSubmit={submit}
                  noValidate
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e);
                  }}
                  className="flex flex-col gap-space-lg"
                >
                  <div className="flex flex-col gap-space-md">
                    <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-surface-container-low px-3 py-1 font-label-sm text-label-sm font-medium text-on-surface">
                      <span className="h-1.5 w-1.5 rounded-full bg-success" />
                      Support team is active · Typical response &lt; 2h
                    </span>
                    <div>
                      <h1 className="font-headline-lg text-headline-lg text-on-surface">How can we help you today?</h1>
                      <p className="mt-space-sm font-body-md text-body-md text-secondary">
                        Have a question, found a bug, or want to share feedback? Tell us below and a real person from our team will
                        get back to you.
                      </p>
                    </div>
                  </div>

                  {formError && (
                    <div
                      role="alert"
                      className="flex items-start gap-space-sm rounded-lg border border-critical-line bg-critical-container px-space-md py-space-sm font-body-sm text-body-sm text-on-critical-container"
                    >
                      <Icon name="error" size={18} className="mt-px shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <Field id={ids.name} label="Your name" required error={errorFor('name')}>
                    <div className="relative">
                      <Icon name="person" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
                      <input
                        id={ids.name}
                        value={form.name}
                        onChange={set('name')}
                        onBlur={blur('name')}
                        autoComplete="name"
                        maxLength={LIMITS.name}
                        placeholder="e.g. Alex Morgan"
                        aria-required="true"
                        aria-invalid={Boolean(errorFor('name'))}
                        aria-describedby={describedBy('name')}
                        className={inputCls(errorFor('name'))}
                      />
                    </div>
                  </Field>

                  <Field id={ids.email} label="Email address" required error={errorFor('email')} hint="We’ll send our reply here.">
                    <div className="relative">
                      <Icon name="alternate_email" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
                      <input
                        id={ids.email}
                        type="email"
                        inputMode="email"
                        value={form.email}
                        onChange={set('email')}
                        onBlur={blur('email')}
                        autoComplete="email"
                        maxLength={LIMITS.email}
                        placeholder="alex@company.com"
                        aria-required="true"
                        aria-invalid={Boolean(errorFor('email'))}
                        aria-describedby={describedBy('email') || `${ids.email}-hint`}
                        className={inputCls(errorFor('email'))}
                      />
                    </div>
                  </Field>

                  <Field id={ids.type} label="Issue type" optional>
                    <div className="relative">
                      <Icon name="category" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
                      <select
                        id={ids.type}
                        value={form.issueType}
                        onChange={set('issueType')}
                        className={`${inputCls(false)} appearance-none pr-10 ${form.issueType ? '' : 'text-secondary'}`}
                      >
                        {ISSUE_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <Icon name="expand_more" size={20} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-secondary" />
                    </div>
                  </Field>

                  <Field
                    id={ids.message}
                    label="Message"
                    required
                    error={errorFor('message')}
                    aside={
                      <span className={`tnum font-label-sm text-label-sm ${msgLen > LIMITS.message ? 'text-error' : 'text-secondary'}`}>
                        {msgLen > LIMITS.message * 0.8 ? `${msgLen} / ${LIMITS.message}` : <span className="hidden sm:inline">Details help us resolve things faster</span>}
                      </span>
                    }
                  >
                    <textarea
                      id={ids.message}
                      value={form.message}
                      onChange={set('message')}
                      onBlur={blur('message')}
                      rows={6}
                      placeholder="Tell us what happened or how we can help. Include any steps or error messages if relevant…"
                      aria-required="true"
                      aria-invalid={Boolean(errorFor('message'))}
                      aria-describedby={describedBy('message')}
                      className={`input h-auto min-h-36 resize-y py-space-sm font-body-md text-body-md leading-relaxed ${
                        errorFor('message') ? 'border-error focus:border-error' : ''
                      }`}
                    />
                  </Field>

                  <div className="flex flex-col items-center gap-space-sm">
                    <button type="submit" disabled={sending} className="btn-primary h-12 w-full font-headline-sm text-body-lg">
                      {sending ? (
                        <>
                          <span className="h-4 w-4 rounded-full border-2 border-on-primary/40 border-t-on-primary motion-safe:animate-spin" />
                          Sending…
                        </>
                      ) : (
                        <>
                          Send message
                          <Icon name="send" size={18} />
                        </>
                      )}
                    </button>
                    <p className="hidden items-center gap-1 font-label-sm text-label-sm text-secondary sm:flex">
                      Press <span className="kbd">{isMac ? '⌘' : 'Ctrl'}</span> + <span className="kbd">Enter</span> to send
                    </p>
                  </div>

                  <p className="flex items-start justify-center gap-1.5 text-center font-body-sm text-body-sm text-secondary">
                    <Icon name="lock" size={16} className="mt-px shrink-0 text-success" />
                    Your information is confidential and only used to resolve your request.
                  </p>
                </form>
              )}
            </div>
          </div>

          <div className="mt-space-lg flex flex-wrap items-center justify-center gap-x-space-xl gap-y-space-sm font-body-sm text-body-sm text-secondary">
            <span className="flex items-center gap-1.5 text-center sm:whitespace-nowrap">
              <Icon name="confirmation_number" size={16} className="text-primary" />
              Every message gets a tracked reference number
            </span>
            <span className="flex items-center gap-1.5 text-center sm:whitespace-nowrap">
              <Icon name="support_agent" size={16} className="text-success" />
              A real person reads every message
            </span>
          </div>
        </div>
      </main>

      <footer className="border-t border-line bg-surface-container-low">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-space-sm px-margin py-space-lg font-body-sm text-body-sm text-secondary sm:flex-row">
          <span>© {YEAR} SupportIQ</span>
          <span className="flex items-center gap-space-lg">
            <Link to="/feedback" className="hover:text-on-surface">
              Submit a request
            </Link>
            <Link to="/login" className="hover:text-on-surface">
              Agent sign in
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
