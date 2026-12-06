import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import Icon from '../../components/ui/Icon';
import Menu from '../../components/ui/Menu';
import { useToast } from '../../components/ui/Toaster';
import useHotkeys from '../../hooks/useHotkeys';
import useNow from '../../hooks/useNow';
import { systemApi, ticketsApi } from '../../lib/api';
import { CATEGORIES, categoryLabel, displayName } from '../../lib/tickets';
import { setTicketList } from '../../stores/ticketNavigation';
import StatCards from './StatCards';
import TicketRow from './TicketRow';
import InboxZero, { NoMatches } from './InboxZero';
import { PAGE_SIZE, useInboxData, useInboxFilters } from './useInboxQuery';

const all = (label = 'All') => ({ value: 'all', label });
const FILTERS = {
  status: [
    { value: 'open', label: 'Open' },
    { value: 'new', label: 'New' },
    { value: 'pending_approval', label: 'Pending approval' },
    { value: 'escalated', label: 'Escalated' },
    { value: 'closed', label: 'Resolved' },
    all(),
  ],
  category: [all(), ...CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }))],
  priority: [
    all(),
    { value: 'critical', label: 'P0 · Critical' },
    { value: 'high', label: 'P1 · High' },
    { value: 'medium', label: 'P2 · Normal' },
    { value: 'low', label: 'P3 · Low' },
  ],
  source: [all(), { value: 'email', label: 'Email' }, { value: 'feedback', label: 'Web form' }],
  date: [
    { value: 'any', label: 'Any time' },
    { value: 'today', label: 'Today' },
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
  ],
  sort: [
    { value: 'priority', label: 'Priority & SLA' },
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
  ],
};

const TABS = [
  { value: 'all', label: 'All Tickets', count: 'all', badge: 'bg-secondary-container text-on-secondary-container' },
  { value: 'mine', label: 'Assigned to Me', count: 'mine' },
  { value: 'unassigned', label: 'Unassigned', count: 'unassigned' },
  { value: 'critical', label: 'Critical', count: 'critical', badge: 'bg-error-container font-semibold text-on-error-container' },
];

const SORT_CAPTION = { priority: 'Auto-ranked by AI Priority', newest: 'Newest first', oldest: 'Oldest first' };

function LiveSync({ syncedAt, status, now }) {
  const ago = syncedAt ? Math.max(0, Math.round((now - syncedAt) / 1000)) : null;
  const label = ago == null ? 'connecting' : ago < 60 ? `${ago}s ago` : `${Math.round(ago / 60)}m ago`;
  const offline = status === 'error';
  return (
    <div className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-low px-2.5 py-1 font-label-xs text-label-xs text-secondary">
      <span className={`h-2 w-2 rounded-full ${offline ? 'bg-critical' : 'bg-emerald-500 motion-safe:animate-pulse'}`} />
      <span className="font-medium text-on-surface">{offline ? 'Sync paused' : 'Live Sync'}</span>
      <span className="text-outline">· {label}</span>
    </div>
  );
}

function SearchBox({ value, onChange, inputRef }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return undefined;
    const t = setTimeout(() => onChange(text), 300);
    return () => clearTimeout(t);
  }, [text, value, onChange]);

  return (
    <div className="relative min-w-[240px] flex-1">
      <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-[7px] text-secondary" />
      <input
        ref={inputRef}
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur();
          if (e.key === 'Enter') onChange(text);
        }}
        placeholder="Search tickets by title, customer, or keywords..."
        aria-label="Search tickets"
        className="h-8 w-full rounded-lg bg-surface-container-low pl-9 pr-8 font-body-sm text-body-sm text-on-surface transition-all placeholder:text-secondary focus:bg-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-primary-container dark:focus:bg-surface [&::-webkit-search-cancel-button]:hidden"
      />
      <span className="pointer-events-none absolute right-2.5 top-1.5 rounded bg-surface-container-highest px-1.5 py-0.5 font-mono text-[11px] leading-[14px] text-secondary">
        /
      </span>
    </div>
  );
}

function Kbd({ children }) {
  return <span className="rounded bg-surface-container-high px-1.5 py-0.5 font-mono text-[10px] text-on-surface">{children}</span>;
}

export default function InboxPage() {
  const { summary } = useOutletContext();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { filters, setFilters, isFiltered } = useInboxFilters();
  const { items, total, totalPages, counts, status, error, syncedAt, reload } = useInboxData(filters);
  const now = useNow(15_000);
  const [compact, setCompact] = useState(() => localStorage.getItem('siq-inbox-density') === 'compact');
  const [selected, setSelected] = useState(-1);
  const searchRef = useRef(null);
  const rowRefs = useRef([]);

  // Tickets with a pending (undoable) action disappear right away
  const rows = useMemo(() => items.filter((t) => !toast.pendingIds.has(t._id)), [items, toast.pendingIds]);
  const page = Number(filters.page) || 1;
  const listUrl = location.pathname + location.search;

  useEffect(() => {
    setTicketList(rows.map((t) => t._id), listUrl);
  }, [rows, listUrl]);

  useEffect(() => {
    setSelected((i) => (i >= rows.length ? rows.length - 1 : i));
  }, [rows.length]);

  useEffect(() => {
    if (selected >= 0) rowRefs.current[selected]?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const setDensity = (c) => {
    setCompact(c);
    localStorage.setItem('siq-inbox-density', c ? 'compact' : 'split');
  };

  const open = (t) => navigate(`/tickets/${t._id}`);

  const resolve = (t) =>
    toast.runWithUndo({
      message: `Resolving ${t.ticketNumber}…`,
      doneMessage: `${t.ticketNumber} resolved`,
      ticketIds: [t._id],
      commit: (o) => ticketsApi.update(t._id, { status: 'resolved' }, o),
    });

  const approve = (t) => {
    if (!t.replyDraft || !['new', 'pending_approval'].includes(t.status)) {
      toast.show({ message: `${t.ticketNumber} has no AI draft to approve. Open it to write a reply.`, tone: 'info' });
      return;
    }
    toast.runWithUndo({
      message: `Sending AI draft to ${displayName(t)}…`,
      doneMessage: `Reply sent · ${t.ticketNumber} resolved`,
      ticketIds: [t._id],
      commit: (o) => ticketsApi.approve(t._id, undefined, o),
    });
  };

  const current = rows[selected];
  useHotkeys({
    j: () => setSelected((i) => Math.min(rows.length - 1, i + 1)),
    k: () => setSelected((i) => Math.max(0, i - 1)),
    ArrowDown: () => setSelected((i) => Math.min(rows.length - 1, i + 1)),
    ArrowUp: () => setSelected((i) => Math.max(0, i - 1)),
    Enter: () => current && open(current),
    e: () => current && resolve(current),
    a: () => current && approve(current),
    '/': () => searchRef.current?.focus(),
    '?': () =>
      toast.show({
        message: 'J / K move · Enter open · E resolve · A approve AI draft · / search · Esc back from a ticket',
        duration: 6000,
      }),
    ']': () => page < totalPages && setFilters({ page: String(page + 1) }),
    '[': () => page > 1 && setFilters({ page: String(page - 1) }),
  });

  const checkStatus = async () => {
    try {
      await systemApi.health();
      toast.show({ message: 'All systems operational: API and database are reachable.', tone: 'success' });
    } catch (err) {
      toast.show({ message: `API problem: ${err.message}`, tone: 'error' });
    }
  };

  const loading = status === 'loading';
  const empty = status === 'ready' && rows.length === 0;
  const inboxZero = empty && !isFiltered && page === 1;
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(total, (page - 1) * PAGE_SIZE + items.length);

  return (
    <div className="flex w-full flex-col pb-16">
      {/* Header */}
      <div className="flex flex-col gap-space-md px-space-xl pb-space-md pt-space-lg md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-space-md">
          <div className="flex items-center gap-space-sm">
            <h1 className="font-headline-lg text-headline-lg tracking-tight text-on-surface">Inbox</h1>
            <span className="inline-flex items-center rounded-full bg-surface-container-high px-2 py-0.5 font-label-xs text-label-xs font-semibold text-on-surface-variant">
              {counts ? `${counts.all} ${filters.status === 'open' ? 'Active' : 'Total'}` : '…'}
            </span>
          </div>
          <LiveSync syncedAt={syncedAt} status={status} now={now} />
        </div>
        <div className="flex items-center gap-space-sm">
          <div className="hidden items-center rounded-lg bg-surface-container-low p-0.5 sm:flex" role="group" aria-label="Row density">
            {[
              { c: false, icon: 'view_agenda', label: 'Split' },
              { c: true, icon: 'table_rows', label: 'Compact' },
            ].map((d) => (
              <button
                key={d.label}
                type="button"
                aria-pressed={compact === d.c}
                onClick={() => setDensity(d.c)}
                className={`flex items-center gap-1 rounded px-2.5 py-1 font-label-sm text-label-sm transition-colors ${
                  compact === d.c ? 'bg-surface-container-lowest text-on-surface shadow-sm dark:bg-surface-container-high' : 'text-secondary hover:text-on-surface'
                }`}
              >
                <Icon name={d.icon} size={16} className={compact === d.c ? 'text-primary' : ''} />
                {d.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => reload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-surface-container px-3 py-1.5 font-label-sm text-label-sm text-on-surface-variant transition-colors hover:bg-surface-container-high"
          >
            <Icon name="refresh" size={18} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Metric cards */}
      <div className="mb-space-lg px-space-xl">
        <StatCards summary={summary} />
      </div>

      {/* Tabs + filters */}
      <div className="mb-space-md flex flex-col gap-space-md px-space-xl">
        <div className="flex items-center justify-between overflow-x-auto pb-1">
          <div className="flex items-center gap-space-sm" role="tablist" aria-label="Queues">
            {TABS.map((tab) => {
              const active = filters.tab === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilters({ tab: tab.value })}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-1.5 font-label-sm text-label-sm transition-colors ${
                    active
                      ? 'bg-surface-container-lowest font-semibold text-primary shadow-sm dark:border dark:border-primary-container/50 dark:bg-ai-container'
                      : 'text-secondary hover:bg-surface-container-lowest hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`tnum rounded-full px-1.5 font-label-xs text-label-xs ${
                      active || tab.value === 'critical' ? tab.badge || 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container text-secondary'
                    }`}
                  >
                    {counts ? counts[tab.count] : '–'}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="hidden items-center gap-2 font-label-xs text-label-xs text-secondary lg:flex">
            <span>Displaying queue:</span>
            <span className="font-medium text-on-surface">{SORT_CAPTION[filters.sort]}</span>
          </div>
        </div>

        <div className="card flex flex-wrap items-center justify-between gap-space-sm p-space-sm">
          <SearchBox value={filters.search} onChange={(search) => setFilters({ search }, { replace: true })} inputRef={searchRef} />
          <div className="flex flex-wrap items-center gap-1.5">
            <Menu label="Status" value={filters.status} options={FILTERS.status} onChange={(status) => setFilters({ status })} />
            <Menu label="Category" value={filters.category} options={FILTERS.category} onChange={(category) => setFilters({ category })} />
            <Menu label="Priority" value={filters.priority} options={FILTERS.priority} onChange={(priority) => setFilters({ priority })} />
            <Menu label="Source" value={filters.source} options={FILTERS.source} onChange={(source) => setFilters({ source })} />
            <Menu label="Date" value={filters.date} options={FILTERS.date} onChange={(date) => setFilters({ date })} align="right" />
            <div className="mx-1 hidden h-5 w-px bg-surface-container-high sm:block" />
            <Menu icon="sort" value={filters.sort} options={FILTERS.sort} onChange={(sort) => setFilters({ sort })} align="right" />
          </div>
        </div>
      </div>

      {/* Table / states */}
      <div className="flex flex-col px-space-xl">
        {status === 'error' && !items.length ? (
          <div className="card flex flex-col items-center gap-space-md px-space-lg py-16 text-center" role="alert">
            <Icon name="cloud_off" size={28} className="text-critical" />
            <p className="font-body-md text-body-md text-on-surface">Couldn’t load tickets: {error?.message}</p>
            <button type="button" className="btn-secondary" onClick={() => reload()}>
              Try again
            </button>
          </div>
        ) : inboxZero ? (
          <InboxZero
            resolvedToday={summary?.resolvedToday}
            onViewResolved={() => setFilters({ status: 'closed', sort: 'newest' })}
            onCheckStatus={checkStatus}
          />
        ) : empty ? (
          <NoMatches onClear={() => navigate('/inbox')} />
        ) : (
          <div className="card flex flex-col overflow-hidden" role="grid" aria-label="Tickets" aria-busy={loading}>
            <div
              role="row"
              className="flex h-10 items-center bg-surface-container-low/70 px-space-md font-label-xs text-label-xs uppercase tracking-wider text-secondary"
            >
              <div role="columnheader" className="w-24 shrink-0 px-2">Priority</div>
              <div role="columnheader" className="w-48 shrink-0 px-2">Customer</div>
              <div role="columnheader" className="flex-1 px-3">Subject &amp; Message Context</div>
              <div role="columnheader" className="hidden w-48 shrink-0 px-2 lg:block">AI Intent / Tag</div>
              <div role="columnheader" className="hidden w-28 shrink-0 px-2 md:block">Sentiment</div>
              <div role="columnheader" className="w-36 shrink-0 px-2">Status</div>
              <div role="columnheader" className="w-32 shrink-0 px-2 text-right">Time / SLA</div>
            </div>
            <div className={`flex flex-col transition-opacity ${loading ? 'opacity-60' : ''}`}>
              {loading && !items.length
                ? Array.from({ length: 6 }, (_, i) => (
                    <div key={i} className="flex items-center gap-space-md px-space-md py-4">
                      <div className="h-3 w-16 animate-pulse rounded bg-surface-container" />
                      <div className="h-3 w-32 animate-pulse rounded bg-surface-container" />
                      <div className="h-3 flex-1 animate-pulse rounded bg-surface-container" />
                    </div>
                  ))
                : rows.map((t, i) => (
                    <TicketRow
                      key={t._id}
                      ref={(el) => (rowRefs.current[i] = el)}
                      ticket={t}
                      selected={i === selected}
                      compact={compact}
                      now={now}
                      onOpen={open}
                      onSelect={() => setSelected(i)}
                    />
                  ))}
            </div>
          </div>
        )}
      </div>

      {/* Shortcuts + pagination footer */}
      <div className="fixed bottom-0 left-0 right-0 z-30 flex h-11 items-center justify-between bg-surface-container-lowest/90 px-space-lg shadow-[0_-1px_6px_rgba(0,0,0,0.03)] backdrop-blur-md dark:border-t dark:border-line lg:left-sidebar">
        <div className="flex items-center gap-space-md font-label-xs text-label-xs text-secondary">
          <div className="flex items-center gap-1">
            <Kbd>J</Kbd>
            <Kbd>K</Kbd>
            <span className="ml-1 text-on-surface-variant">Navigate</span>
          </div>
          <div className="hidden items-center gap-1 sm:flex">
            <Kbd>↵</Kbd>
            <span className="ml-1 text-on-surface-variant">Open</span>
          </div>
          <div className="hidden items-center gap-1 md:flex">
            <Kbd>E</Kbd>
            <span className="ml-1 text-on-surface-variant">Resolve</span>
          </div>
          <div className="hidden items-center gap-1 md:flex">
            <Kbd>A</Kbd>
            <span className="ml-1 text-on-surface-variant">Approve Draft</span>
          </div>
          <div className="hidden items-center gap-1 lg:flex">
            <Kbd>/</Kbd>
            <span className="ml-1 text-on-surface-variant">Search</span>
          </div>
          <div className="hidden items-center gap-1 sm:flex">
            <Kbd>?</Kbd>
            <span className="ml-1 text-on-surface-variant">Shortcuts</span>
          </div>
        </div>
        <div className="flex items-center gap-space-md font-label-xs text-label-xs text-secondary">
          <span className="tnum">
            Showing{' '}
            <strong className="font-semibold text-on-surface">
              {from}–{to}
            </strong>{' '}
            of {total} tickets
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setFilters({ page: String(page - 1) })}
              className="flex h-6 w-6 items-center justify-center rounded text-on-surface transition-colors hover:bg-surface-container disabled:text-secondary disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <Icon name="chevron_left" size={16} />
            </button>
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= totalPages}
              onClick={() => setFilters({ page: String(page + 1) })}
              className="flex h-6 w-6 items-center justify-center rounded text-on-surface transition-colors hover:bg-surface-container disabled:text-secondary disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <Icon name="chevron_right" size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
