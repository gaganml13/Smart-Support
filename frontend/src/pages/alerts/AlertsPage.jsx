import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/ui/Icon';
import { TICKETS_CHANGED, useToast } from '../../components/ui/Toaster';
import { useAuth } from '../../auth/AuthContext';
import useNow from '../../hooks/useNow';
import { alertsApi } from '../../lib/api';
import { formatDateTime, timeAgo } from '../../lib/tickets';
import AlertCard from './AlertCard';
import { SEVERITY_ORDER, alertRef, isOpenAlert, severityMeta, sortAlerts } from './alertMeta';

const POLL_MS = 30_000;
const CLOSED_LIMIT = 10;

const STATUS_COPY = {
  incident: { msg: (a) => `${alertRef(a)} escalated to incident`, done: 'Incident opened' },
  active: { msg: (a) => `${alertRef(a)} moved back to active`, done: null },
  resolved: { msg: (a) => `${alertRef(a)} resolved`, done: null },
  dismissed: { msg: (a) => `${alertRef(a)} dismissed as a false positive`, done: null },
};

function StatCard({ label, value, sub, icon, tone = 'neutral' }) {
  const tones = {
    neutral: 'bg-surface-container-high text-on-surface-variant',
    critical: 'bg-critical-container text-critical',
    primary: 'bg-ai-container text-on-ai-container',
    success: 'bg-success-container text-on-success-container',
  };
  return (
    <div className="card flex items-start justify-between gap-space-md p-space-lg">
      <div className="min-w-0">
        <p className="font-label-xs text-label-xs uppercase tracking-wider text-secondary">{label}</p>
        <p className="tnum mt-space-sm font-headline-lg text-headline-lg text-on-surface">{value}</p>
        <p className="mt-1 font-label-sm text-label-sm text-secondary">{sub}</p>
      </div>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>
        <Icon name={icon} size={20} />
      </span>
    </div>
  );
}

function AllClear({ lastChecked }) {
  return (
    <div className="card flex flex-col items-center gap-space-md px-space-xl py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-container text-on-success-container">
        <Icon name="verified_user" size={30} />
      </span>
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">All systems nominal</h2>
        <p className="mx-auto mt-1 max-w-md font-body-md text-body-md text-secondary">
          No ticket spikes right now. Every 15 minutes the detector clusters the last hour’s tickets and raises an alert here
          when one topic suddenly takes off.
        </p>
      </div>
      {lastChecked && <p className="font-label-sm text-label-sm text-muted">Last refreshed {lastChecked}</p>}
    </div>
  );
}

function ResolvedList({ alerts, canManage, onReopen, now }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-space-md px-space-lg py-space-md text-left hover:bg-surface-container-low"
      >
        <span className="flex items-center gap-space-sm">
          <Icon name="task_alt" size={20} className="text-success" />
          <span className="font-headline-sm text-headline-sm text-on-surface">Recently closed alerts</span>
          <span className="font-label-sm text-label-sm text-secondary">({alerts.length})</span>
        </span>
        <span className="flex items-center gap-1 font-label-sm text-label-sm text-secondary">
          {open ? 'Collapse' : 'Expand'}
          <Icon name={open ? 'expand_less' : 'expand_more'} size={18} />
        </span>
      </button>
      {open && (
        <ul className="flex flex-col gap-space-sm px-space-lg pb-space-lg">
          {alerts.map((a) => (
            <li key={a._id} className="flex flex-wrap items-center gap-space-md rounded-lg bg-surface-container-low px-space-md py-space-sm">
              <span className={`h-2 w-2 shrink-0 rounded-full ${a.status === 'resolved' ? 'bg-success' : 'bg-outline'}`} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-space-sm font-body-sm text-body-sm font-medium text-on-surface">
                  {a.title}
                  <span className="rounded bg-surface-container-high px-1.5 py-0.5 font-mono text-[11px] text-secondary">{alertRef(a)}</span>
                </p>
                <p className="font-label-sm text-label-sm text-secondary">
                  {a.status === 'resolved' ? 'Resolved' : 'Dismissed as false positive'}{' '}
                  {a.statusChangedAt ? `${formatDateTime(a.statusChangedAt)} (${timeAgo(a.statusChangedAt, now)})` : ''} · {a.count} tickets ·{' '}
                  {severityMeta(a.severity).short} severity
                </p>
              </div>
              {canManage && (
                <button type="button" onClick={() => onReopen(a)} className="btn-ghost h-8 px-space-md text-primary">
                  <Icon name="restart_alt" size={16} />
                  Reopen
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function AlertsPage() {
  const { can } = useAuth();
  const canManage = can('alerts.manage');
  const { runWithUndo, show } = useToast();
  const now = useNow(30_000);

  const [alerts, setAlerts] = useState(null); // open + recently closed
  const [details, setDetails] = useState({}); // id -> GET /alerts/:id
  const [timelines, setTimelines] = useState({}); // id -> GET /alerts/:id/timeline
  const [overrides, setOverrides] = useState({}); // id -> status while an Undo window is open
  const [severity, setSeverity] = useState('all');
  const [error, setError] = useState(null);
  const [failed, setFailed] = useState({}); // id -> true when its tickets/timeline didn't load
  const [loadedAt, setLoadedAt] = useState(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const [open, closed] = await Promise.all([
        alertsApi.list({ status: 'active,incident', limit: 100 }),
        alertsApi.list({ status: 'resolved,dismissed', limit: CLOSED_LIMIT }),
      ]);
      if (mine !== seq.current) return;
      setAlerts([...open.items, ...closed.items]);
      setError(null);
      setLoadedAt(Date.now());
      // Linked tickets + hourly timeline for each open alert, in parallel
      const results = await Promise.allSettled(
        open.items.map((a) => Promise.all([alertsApi.get(a._id), alertsApi.timeline(a._id, 24)]))
      );
      if (mine !== seq.current) return;
      const d = {};
      const t = {};
      const f = {};
      results.forEach((r, i) => {
        if (r.status !== 'fulfilled') {
          f[open.items[i]._id] = true;
          return;
        }
        d[open.items[i]._id] = r.value[0];
        t[open.items[i]._id] = r.value[1];
      });
      setDetails((prev) => ({ ...prev, ...d }));
      setTimelines((prev) => ({ ...prev, ...t }));
      setFailed(f);
    } catch (err) {
      if (mine === seq.current) setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => !document.hidden && load(), POLL_MS);
    const onChange = () => load();
    window.addEventListener(TICKETS_CHANGED, onChange);
    return () => {
      clearInterval(timer);
      window.removeEventListener(TICKETS_CHANGED, onChange);
    };
  }, [load]);

  const withStatus = useMemo(
    () => (alerts || []).map((a) => (overrides[a._id] ? { ...a, status: overrides[a._id] } : a)),
    [alerts, overrides]
  );
  const open = useMemo(() => sortAlerts(withStatus.filter(isOpenAlert)), [withStatus]);
  const closed = useMemo(
    () =>
      withStatus
        .filter((a) => !isOpenAlert(a))
        .sort((a, b) => new Date(b.statusChangedAt || b.updatedAt) - new Date(a.statusChangedAt || a.updatedAt)),
    [withStatus]
  );
  const visible = severity === 'all' ? open : open.filter((a) => a.severity === severity);

  const bySeverity = Object.fromEntries(SEVERITY_ORDER.map((s) => [s, open.filter((a) => a.severity === s).length]));
  const incidents = open.filter((a) => a.status === 'incident').length;
  const affected = open.reduce((n, a) => n + (a.count || 0), 0);
  const startOfDay = new Date(now).setHours(0, 0, 0, 0);
  const resolvedToday = closed.filter((a) => a.status === 'resolved' && new Date(a.statusChangedAt) >= startOfDay);

  const setOverride = (id, status) =>
    setOverrides((o) => {
      const next = { ...o };
      if (status) next[id] = status;
      else delete next[id];
      return next;
    });

  const changeStatus = (alert, status, message) => {
    setOverride(alert._id, status);
    runWithUndo({
      message: message || STATUS_COPY[status].msg(alert),
      doneMessage: STATUS_COPY[status].done,
      commit: (opts) => alertsApi.setStatus(alert._id, status, opts),
      onUndo: () => setOverride(alert._id, null),
      onError: () => setOverride(alert._id, null),
      onCommit: () => load().finally(() => setOverride(alert._id, null)),
    });
  };

  const bulkReply = (alert, body, resolve, count) => {
    runWithUndo({
      message: `Bulk reply to ${count} ${count === 1 ? 'customer' : 'customers'} · ${alertRef(alert)}`,
      tone: 'sent',
      commit: (opts) => alertsApi.bulkReply(alert._id, body, resolve, opts),
      onCommit: (r) => {
        const parts = [`Sent ${r.sent.length}`];
        if (r.skipped.length) parts.push(`skipped ${r.skipped.length}`);
        if (r.failed.length) parts.push(`failed ${r.failed.length}`);
        show({ message: `Bulk reply finished: ${parts.join(' · ')}`, tone: r.failed.length ? 'error' : 'success', duration: 6000 });
        load();
      },
    });
  };

  const chips = [
    { value: 'all', label: `All severities (${open.length})` },
    ...SEVERITY_ORDER.filter((s) => bySeverity[s]).map((s) => ({ value: s, label: `${severityMeta(s).short} (${bySeverity[s]})` })),
  ];

  return (
    <div className="flex flex-col gap-space-xl px-margin pb-space-xl pt-space-lg md:px-space-xl">
      <div className="flex flex-wrap items-start justify-between gap-space-md">
        <div>
          <div className="flex flex-wrap items-center gap-space-md">
            <h1 className="font-headline-lg text-headline-lg tracking-tight text-on-surface">System &amp; Queue Alerts</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ai-container px-2.5 py-0.5 font-label-sm text-label-sm text-on-ai-container">
              <span className="h-1.5 w-1.5 rounded-full bg-primary-container motion-safe:animate-pulse" />
              Real-time clustering
            </span>
          </div>
          <p className="mt-1 max-w-2xl font-body-md text-body-md text-secondary">
            Spikes of similar tickets, found by clustering the last hour every 15 minutes. Escalate, reply to everyone affected,
            or dismiss false positives.
          </p>
        </div>
        <button type="button" onClick={load} className="btn-secondary">
          <Icon name="refresh" size={18} />
          Refresh
          {loadedAt && <span className="font-label-sm text-label-sm text-muted">· {timeAgo(loadedAt, now)}</span>}
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-space-md rounded-xl border border-critical-line bg-critical-container px-space-lg py-space-md text-on-critical-container">
          <span className="flex items-center gap-space-sm font-body-sm text-body-sm">
            <Icon name="error" size={18} />
            Couldn’t load alerts: {error}
          </span>
          <button type="button" onClick={load} className="btn-ghost h-8 text-on-critical-container">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active anomalies"
          value={alerts ? open.length : '–'}
          sub={`${bySeverity.critical || 0} critical · ${incidents} ${incidents === 1 ? 'incident' : 'incidents'}`}
          icon="warning"
          tone={open.length ? 'critical' : 'neutral'}
        />
        <StatCard label="Tickets in open spikes" value={alerts ? affected : '–'} sub="linked to active clusters" icon="stacks" tone="primary" />
        <StatCard
          label="Resolved today"
          value={alerts ? resolvedToday.length : '–'}
          sub="spikes mitigated"
          icon="check_circle"
          tone="success"
        />
        <div className="flex items-start justify-between gap-space-md rounded-xl bg-primary-container p-space-lg text-on-primary shadow-sm">
          <div>
            <p className="font-label-xs text-label-xs uppercase tracking-wider text-white/80">Detector</p>
            <p className="mt-space-sm font-headline-md text-headline-md">Every 15 min</p>
            <p className="mt-1 font-label-sm text-label-sm text-white/80">Cosine similarity &gt; 0.8 · last hour window</p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
            <Icon name="hub" size={20} />
          </span>
        </div>
      </div>

      {alerts == null && !error ? (
        <div className="flex flex-col gap-space-md">
          {[0, 1].map((i) => (
            <div key={i} className="card h-72 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {open.length > 0 ? (
            <section className="flex flex-col gap-space-md">
              <div className="flex flex-wrap items-center justify-between gap-space-md">
                <div role="tablist" aria-label="Filter by severity" className="flex flex-wrap gap-space-xs">
                  {chips.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      role="tab"
                      aria-selected={severity === c.value}
                      onClick={() => setSeverity(c.value)}
                      className={`rounded-full px-3 py-1 font-label-md text-label-md transition-colors ${
                        severity === c.value
                          ? 'bg-primary-container text-on-primary'
                          : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <span className="font-label-sm text-label-sm text-secondary">
                  Sorted by: <span className="font-semibold text-on-surface">severity, then latest activity</span>
                </span>
              </div>
              <h2 className="flex items-center gap-space-sm font-headline-sm text-headline-sm text-on-surface">
                Active influx incidents
                <span className="rounded-full bg-critical-container px-2 py-0.5 font-label-sm text-label-sm text-on-critical-container">
                  {open.length} open
                </span>
              </h2>
              {visible.map((a) => (
                <AlertCard
                  key={a._id}
                  alert={a}
                  detail={details[a._id]}
                  timeline={timelines[a._id]}
                  failed={failed[a._id]}
                  onRetry={load}
                  canManage={canManage}
                  now={now}
                  onStatus={changeStatus}
                  onBulkReply={bulkReply}
                />
              ))}
              {!visible.length && (
                <p className="card px-space-lg py-space-xl text-center font-body-md text-body-md text-secondary">
                  No open alerts at this severity.
                </p>
              )}
            </section>
          ) : (
            <AllClear lastChecked={loadedAt ? timeAgo(loadedAt, now) : null} />
          )}

          {closed.length > 0 && (
            <ResolvedList
              alerts={closed}
              canManage={canManage}
              now={now}
              onReopen={(a) => changeStatus(a, 'active', `${alertRef(a)} reopened`)}
            />
          )}
        </>
      )}
    </div>
  );
}
