/** OAuth "Web application" client ID; empty turns Google sign-in off. */
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

/** Sign-in / sign-up errors in plain words. */
export function authErrorMessage(err) {
  if (err.status === 403 && /ask your manager/i.test(err.message)) return 'This email isn’t invited yet. Ask your manager.';
  if (err.status === 409) return 'An account with this email already exists. Sign in instead.';
  return err.message;
}
