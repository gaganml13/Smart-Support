import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { NAV_SECTIONS, canSee } from '../config/navigation';
import FullScreenLoader from '../components/ui/FullScreenLoader';

/** Logged-in users only; others go to /login and come back afterwards. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** "/" goes to the first sidebar page the user may open (so a role without ticket access still lands somewhere). */
export function HomeRedirect() {
  const { can } = useAuth();
  const first = NAV_SECTIONS.flatMap((s) => s.items).find((item) => canSee(item, can));
  return <Navigate to={first?.to || '/settings'} replace />;
}

/** Permission-gated routes (holding ANY of `perms`); others land on the inbox. */
export function RequirePermission({ perms }) {
  const { can } = useAuth();
  return can(...perms) ? <Outlet /> : <Navigate to="/" replace />;
}
