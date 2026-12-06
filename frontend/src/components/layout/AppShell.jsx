import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import ErrorBoundary from '../ui/ErrorBoundary';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import useTicketSummary from '../../hooks/useTicketSummary';
import { TICKETS_CHANGED } from '../ui/Toaster';

// Fixed 240px sidebar + 64px top bar; below lg the sidebar becomes a drawer.
export default function AppShell() {
  const { summary, reload } = useTicketSummary();
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false); // drawer below lg; nav clicks close it

  // Badges and counters update as soon as a ticket action commits
  useEffect(() => {
    window.addEventListener(TICKETS_CHANGED, reload);
    return () => window.removeEventListener(TICKETS_CHANGED, reload);
  }, [reload]);

  return (
    <div className="min-h-screen bg-surface">
      <Sidebar summary={summary} open={navOpen} onClose={() => setNavOpen(false)} />
      <TopBar summary={summary} onMenu={() => setNavOpen(true)} />
      <main className="min-h-screen pt-topbar lg:pl-sidebar">
        {/* Pages own their padding (the ticket view has a full-width sticky header) */}
        <ErrorBoundary resetKey={pathname}>
          <Outlet context={{ summary, refreshSummary: reload }} />
        </ErrorBoundary>
      </main>
    </div>
  );
}
