import { useEffect, useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../../auth/AuthContext';
import { GOOGLE_CLIENT_ID, authErrorMessage } from '../../config/auth';
import { useTheme } from '../../theme/ThemeContext';

/**
 * "Continue with Google" plus the "or" divider above an email form. Google renders the button
 * itself (the only way to get an ID token). Without a client ID: hidden in production, and a
 * disabled placeholder in development.
 */
export default function GoogleSignIn({ onError, onSuccess }) {
  const { loginWithGoogle } = useAuth();
  const { isDark } = useTheme();
  const box = useRef(null);
  const [width, setWidth] = useState(0);

  // Google needs a pixel width (200-400): follow the card
  useEffect(() => {
    if (!box.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.min(400, Math.max(200, Math.floor(entry.contentRect.width)))));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  if (!GOOGLE_CLIENT_ID && import.meta.env.PROD) return null;

  const signIn = async ({ credential }) => {
    onError('');
    try {
      await loginWithGoogle(credential);
      onSuccess?.();
    } catch (err) {
      onError(authErrorMessage(err));
    }
  };

  return (
    <>
      {GOOGLE_CLIENT_ID ? (
        <div ref={box} className="flex min-h-10 justify-center" style={{ colorScheme: 'light' }}>
          {width > 0 && (
            <GoogleLogin
              onSuccess={signIn}
              onError={() => onError('Google sign-in didn’t finish. Please try again.')}
              text="continue_with"
              size="large"
              theme={isDark ? 'filled_black' : 'outline'}
              logo_alignment="center"
              width={width}
            />
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <button type="button" disabled className="btn-secondary h-10">
            Continue with Google
          </button>
          <p className="text-center font-label-sm text-label-sm text-secondary">Set VITE_GOOGLE_CLIENT_ID in frontend/.env to enable.</p>
        </div>
      )}
      <div className="flex items-center gap-space-md" role="separator">
        <span className="h-px flex-1 bg-line" />
        <span className="font-label-sm text-label-sm text-secondary">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>
    </>
  );
}
