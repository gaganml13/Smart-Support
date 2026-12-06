import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import AuthLayout from '../components/auth/AuthLayout';
import GoogleSignIn from '../components/auth/GoogleSignIn';
import { Field, FormError, PasswordField, SubmitButton } from '../components/auth/fields';
import { authErrorMessage } from '../config/auth';
import FullScreenLoader from '../components/ui/FullScreenLoader';

// Seeded demo users (backend `npm run seed:demo`); shown in development only.
// With VITE_DEMO_PASSWORD (= SEED_PASSWORD) set in frontend/.env a click signs straight in.
const DEMO_ACCOUNTS = [
  { name: 'Morgan Hale', role: 'Manager', email: 'morgan.hale@supportiq.local' },
  { name: 'Marcus Reid', role: 'Billing Lead', email: 'marcus.reid@supportiq.local' },
  { name: 'Priya Nair', role: 'Billing Agent', email: 'priya.nair@supportiq.local' },
  { name: 'Kenji Tanaka', role: 'Technical Agent', email: 'kenji.tanaka@supportiq.local' },
  { name: 'Amara Okafor', role: 'Accounts Agent', email: 'amara.okafor@supportiq.local' },
];
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD || '';

export default function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/inbox';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'authenticated') return <Navigate to={from} replace />;

  const signIn = async (emailValue, passwordValue) => {
    setError('');
    setSubmitting(true);
    try {
      await login(emailValue.trim(), passwordValue);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.status === 401 ? 'That email and password don’t match an account.' : authErrorMessage(err));
      setSubmitting(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    return signIn(email, password);
  };
  const quickLogin = (a) => {
    setEmail(a.email);
    if (DEMO_PASSWORD) {
      setPassword(DEMO_PASSWORD);
      return signIn(a.email, DEMO_PASSWORD);
    }
  };

  return (
    <AuthLayout title="Sign in to SupportIQ">
      <form onSubmit={submit} className="card flex flex-col gap-space-md p-space-xl dark:shadow-overlay" noValidate>
        <FormError message={error} />
        <GoogleSignIn onError={setError} onSuccess={() => navigate(from, { replace: true })} />

        <Field label="Work email">
          <input
            type="email"
            autoComplete="username"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="input"
          />
        </Field>
        <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} />

        <SubmitButton busy={submitting} busyLabel="Signing in…" disabled={!email || !password}>
          Sign in
        </SubmitButton>
        <p className="text-center font-body-sm text-body-sm text-secondary">
          New to SupportIQ?{' '}
          <Link to="/register" className="font-semibold text-on-surface hover:underline">
            Create account
          </Link>
        </p>
      </form>

      {!import.meta.env.PROD && (
        <div className="mt-space-lg rounded-xl border border-dashed border-line px-space-lg py-space-md">
          <p className="mb-space-sm font-label-xs text-label-xs uppercase tracking-wider text-secondary">
            Demo accounts (dev only)
          </p>
          <div className="flex flex-wrap gap-space-sm">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                disabled={submitting}
                onClick={() => quickLogin(a)}
                title={`${a.name} · ${a.email}`}
                className="rounded-full border border-line bg-surface-container-lowest px-2.5 py-1 font-label-sm text-label-sm text-on-surface-variant hover:border-line-strong hover:text-on-surface disabled:opacity-60"
              >
                {a.role}
                <span className="ml-1 text-secondary">· {a.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
          <p className="mt-space-sm font-body-sm text-body-sm text-secondary">
            {DEMO_PASSWORD ? 'One click signs in.' : 'A click fills the email. Password is SEED_PASSWORD from backend/.env (or set VITE_DEMO_PASSWORD to sign in with one click).'}
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
