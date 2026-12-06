import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi, refreshSession, setAccessToken, setSessionExpiredHandler } from '../lib/api';

const AuthContext = createContext(null);

// Lets other tabs know about a logout so they drop their in-memory token too
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('siq-auth') : null;

export function AuthProvider({ children }) {
  // 'loading' until the first refresh attempt answers, then 'authenticated' | 'anonymous'
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [needsSetup, setNeedsSetup] = useState(false); // no accounts yet: first sign-up becomes manager

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus('anonymous');
  }, []);

  // On load: the access token is gone (memory only), so trade the refresh cookie for a new one
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then(({ user: u }) => {
        if (cancelled) return;
        setUser(u);
        setStatus('authenticated');
      })
      .catch(() => !cancelled && setStatus('anonymous'));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    authApi
      .setupStatus()
      .then((r) => setNeedsSetup(r.needsSetup))
      .catch(() => {}); // only drives a banner
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(clearSession);
    const onMessage = (e) => e.data === 'logout' && clearSession();
    channel?.addEventListener('message', onMessage);
    return () => channel?.removeEventListener('message', onMessage);
  }, [clearSession]);

  // Login, sign-up and Google all answer { user, token }
  const startSession = useCallback(({ user: u, token }) => {
    setAccessToken(token);
    setUser(u);
    setNeedsSetup(false);
    setStatus('authenticated');
    return u;
  }, []);

  const login = useCallback((email, password) => authApi.login(email, password).then(startSession), [startSession]);
  const register = useCallback((fields) => authApi.register(fields).then(startSession), [startSession]);
  const loginWithGoogle = useCallback((credential) => authApi.google(credential).then(startSession), [startSession]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout(); // clears the refresh cookie
    } catch {
      // Still log out locally if the server can't be reached
    }
    clearSession();
    channel?.postMessage('logout');
  }, [clearSession]);

  // True when the user holds ANY of the permissions (the server sends them with the user)
  const can = useCallback((...perms) => Boolean(user && perms.some((p) => user.permissions?.includes(p))), [user]);
  const updateUser = useCallback((u) => setUser(u), []);

  const value = useMemo(
    () => ({ status, user, needsSetup, login, register, loginWithGoogle, logout, can, updateUser }),
    [status, user, needsSetup, login, register, loginWithGoogle, logout, can, updateUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
