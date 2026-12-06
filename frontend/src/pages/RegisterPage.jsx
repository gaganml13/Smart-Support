import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import AuthLayout from '../components/auth/AuthLayout';
import GoogleSignIn from '../components/auth/GoogleSignIn';
import { Field, FormError, PasswordField, SubmitButton } from '../components/auth/fields';
import FullScreenLoader from '../components/ui/FullScreenLoader';
import Icon from '../components/ui/Icon';
import { authErrorMessage } from '../config/auth';

// Same rules as the backend (validators/index.js)
const RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'A letter', test: (p) => /[A-Za-z]/.test(p) },
  { label: 'A number', test: (p) => /\d/.test(p) },
];

function PasswordHint({ password }) {
  const met = RULES.filter((r) => r.test(password)).length;
  const strong = met === RULES.length && (password.length >= 12 || /[^A-Za-z0-9]/.test(password));
  const [label, bars, color] = strong
    ? ['Strong', 3, 'bg-success']
    : met === RULES.length
      ? ['Good', 2, 'bg-primary-container']
      : ['Too weak', password ? 1 : 0, 'bg-critical'];
  return (
    <div className="-mt-space-sm flex flex-col gap-1.5" aria-live="polite">
      <div className="flex items-center gap-space-sm">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-1 flex-1 rounded-full ${n <= bars ? color : 'bg-surface-container-high'}`} />
        ))}
        <span className="w-16 text-right font-label-sm text-label-sm text-secondary">{password ? label : ''}</span>
      </div>
      <ul className="flex flex-wrap gap-x-space-md gap-y-1">
        {RULES.map((r) => {
          const ok = r.test(password);
          return (
            <li key={r.label} className={`flex items-center gap-1 font-label-sm text-label-sm ${ok ? 'text-on-surface' : 'text-secondary'}`}>
              <Icon name={ok ? 'check_circle' : 'radio_button_unchecked'} size={14} filled={ok} />
              {r.label}
              <span className="sr-only">{ok ? ' (met)' : ' (not met)'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function RegisterPage() {
  const { status, needsSetup, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams(); // ?invite=<token>&email=<address> from the invitation email
  const inviteToken = params.get('invite') || undefined;

  const [name, setName] = useState('');
  const [email, setEmail] = useState(params.get('email') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'authenticated') return <Navigate to="/inbox" replace />;

  const valid = RULES.every((r) => r.test(password));
  const mismatch = confirmPassword !== '' && confirmPassword !== password;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password, confirmPassword, inviteToken });
      navigate('/inbox', { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Create your account">
      {needsSetup && (
        <div role="status" className="mb-space-lg flex items-start gap-space-sm rounded-xl border border-ai-line bg-ai-container px-space-lg py-space-md text-on-ai-container">
          <Icon name="verified_user" size={18} className="mt-px shrink-0" />
          <div>
            <p className="font-label-md text-label-md">Create the first manager account</p>
            <p className="mt-0.5 font-body-sm text-body-sm">This workspace has no users yet. The first account manages the team.</p>
          </div>
        </div>
      )}

      <form onSubmit={submit} className="card flex flex-col gap-space-md p-space-xl dark:shadow-overlay" noValidate>
        <FormError message={error} />
        <GoogleSignIn onError={setError} onSuccess={() => navigate('/inbox', { replace: true })} />

        <Field label="Full name">
          <input autoComplete="name" required autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className="input" />
        </Field>
        <Field label="Work email">
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={Boolean(inviteToken && params.get('email'))}
            placeholder="you@company.com"
            className="input read-only:text-secondary"
          />
        </Field>
        <PasswordField label="Password" autoComplete="new-password" value={password} onChange={setPassword} />
        <PasswordHint password={password} />
        <PasswordField label="Confirm password" autoComplete="new-password" value={confirmPassword} onChange={setConfirmPassword} />
        {mismatch && <p className="-mt-space-sm font-label-sm text-label-sm text-critical">Passwords don’t match yet.</p>}

        <SubmitButton busy={submitting} busyLabel="Creating account…" disabled={!name.trim() || !email || !valid || password !== confirmPassword}>
          Create account
        </SubmitButton>
        <p className="text-center font-body-sm text-body-sm text-secondary">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-on-surface hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
