import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { RequireAuth, RequirePermission } from './auth/guards';
import { ThemeProvider } from './theme/ThemeContext';
import { HomeRedirect } from './auth/guards';
import AppShell from './components/layout/AppShell';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import SettingsPage from './pages/settings/SettingsPage';
import InboxPage from './pages/inbox/InboxPage';
import TicketDetailPage from './pages/ticket/TicketDetailPage';
import ApprovalQueuePage from './pages/approvals/ApprovalQueuePage';
import EscalatedPage from './pages/escalated/EscalatedPage';
import AlertsPage from './pages/alerts/AlertsPage';
import FeedbackPage from './pages/feedback/FeedbackPage';
import { ToastProvider } from './components/ui/Toaster';
import NotFoundPage from './pages/NotFoundPage';

// Chart-heavy pages (recharts) load on demand so the inbox bundle stays small
const AnalyticsPage = lazy(() => import('./pages/analytics/AnalyticsPage'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage'));
const PageLoading = () => <div className="m-space-xl h-64 animate-pulse rounded-xl bg-surface-container-low" />;

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            {/* public: customers contact support without an account */}
            <Route path="/feedback" element={<FeedbackPage />} />
            <Route element={<RequireAuth />}>
              <Route element={<AppShell />}>
                <Route index element={<HomeRedirect />} />
                <Route path="/inbox" element={<InboxPage />} />
                <Route path="/tickets/:id" element={<TicketDetailPage />} />
                <Route element={<RequirePermission perms={['tickets.approve']} />}>
                  <Route path="/approvals" element={<ApprovalQueuePage />} />
                </Route>
                <Route path="/escalated" element={<EscalatedPage />} />
                <Route path="/alerts" element={<AlertsPage />} />
                <Route element={<RequirePermission perms={['analytics.view']} />}>
                  <Route path="/analytics" element={<Suspense fallback={<PageLoading />}><AnalyticsPage /></Suspense>} />
                </Route>
                <Route element={<RequirePermission perms={['reports.view']} />}>
                  <Route path="/reports" element={<Suspense fallback={<PageLoading />}><ReportsPage /></Suspense>} />
                </Route>
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/settings/:tab" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
