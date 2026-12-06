import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ticketsApi } from '../../lib/api';
import { TICKETS_CHANGED } from '../../components/ui/Toaster';

export const PAGE_SIZE = 20;
const POLL_MS = 30_000;

// Inbox state lives in the URL, so Back/Esc and shared links restore the same view
export const DEFAULTS = {
  tab: 'all',
  status: 'open',
  category: 'all',
  priority: 'all',
  source: 'all',
  date: 'any',
  sort: 'priority',
  search: '',
  page: '1',
};

const STATUS_PARAM = {
  open: 'new,pending_approval,escalated',
  new: 'new',
  pending_approval: 'pending_approval',
  escalated: 'escalated',
  closed: 'resolved,auto_resolved',
  all: undefined,
};

function dateFrom(date) {
  const d = new Date();
  if (date === 'today') {
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }
  const days = { '7d': 7, '30d': 30 }[date];
  return days ? new Date(Date.now() - days * 864e5).toISOString() : undefined;
}

/** Filters shared by the list and the tab counts (everything except the tab itself). */
function baseParams(f) {
  return {
    status: STATUS_PARAM[f.status],
    category: f.category === 'all' ? undefined : f.category,
    priority: f.priority === 'all' ? undefined : f.priority,
    source: f.source === 'all' ? undefined : f.source,
    from: dateFrom(f.date),
    search: f.search.trim() || undefined,
  };
}

function listParams(f) {
  const p = { ...baseParams(f), sort: f.sort, page: f.page, limit: PAGE_SIZE };
  if (f.tab === 'mine') p.assigned = 'me';
  if (f.tab === 'unassigned') p.assigned = 'none';
  if (f.tab === 'critical') p.priority = 'critical';
  return p;
}

export function useInboxFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => {
    const f = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) if (params.get(k)) f[k] = params.get(k);
    return f;
  }, [params]);

  /** Change filters; any change other than `page` goes back to page 1. Defaults are left out of the URL. */
  const setFilters = useCallback(
    (patch, { replace = false } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const resetPage = Object.keys(patch).some((k) => k !== 'page');
          for (const [k, v] of Object.entries({ ...patch, ...(resetPage ? { page: '1' } : {}) })) {
            if (v == null || v === '' || v === DEFAULTS[k]) next.delete(k);
            else next.set(k, String(v));
          }
          return next;
        },
        { replace }
      );
    },
    [setParams]
  );

  const isFiltered = Object.keys(DEFAULTS).some((k) => k !== 'page' && k !== 'sort' && filters[k] !== DEFAULTS[k]);
  return { filters, setFilters, isFiltered };
}

/** Fetches the page of tickets + tab counts; refetches on filter change, every 30s and after actions. */
export function useInboxData(filters) {
  const [data, setData] = useState({ items: [], total: 0, totalPages: 0, page: 1 });
  const [counts, setCounts] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [error, setError] = useState(null);
  const [syncedAt, setSyncedAt] = useState(null);
  const controller = useRef(null);
  const key = JSON.stringify(filters);

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      controller.current?.abort();
      const ac = new AbortController();
      controller.current = ac;
      if (!quiet) setStatus((s) => (s === 'ready' ? 'ready' : 'loading'));
      try {
        const f = JSON.parse(key);
        const [list, c] = await Promise.all([
          ticketsApi.list(listParams(f), { signal: ac.signal }),
          ticketsApi.queueCounts(baseParams(f), { signal: ac.signal }),
        ]);
        setData(list);
        setCounts(c);
        setStatus('ready');
        setError(null);
        setSyncedAt(Date.now());
      } catch (err) {
        if (err.cause?.name === 'CanceledError' || err.cause?.code === 'ERR_CANCELED') return;
        setError(err);
        setStatus('error');
      }
    },
    [key]
  );

  useEffect(() => {
    load();
    return () => controller.current?.abort();
  }, [load]);

  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && load({ quiet: true });
    const timer = setInterval(refresh, POLL_MS);
    window.addEventListener(TICKETS_CHANGED, refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener(TICKETS_CHANGED, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  return { ...data, counts, status, error, syncedAt, reload: load };
}
