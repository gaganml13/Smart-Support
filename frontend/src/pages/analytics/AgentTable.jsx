import { useMemo, useState } from 'react';
import Icon from '../../components/ui/Icon';
import Menu from '../../components/ui/Menu';
import { fmtDuration, fmtPercent, initials } from '../../lib/tickets';
import { roleFilters } from './analyticsData';

const PAGE = 5;


const COLUMNS = [
  { key: 'name', label: 'Agent', align: 'left' },
  { key: 'resolved', label: 'Tickets resolved' },
  { key: 'draftUsage', label: 'AI draft usage' },
  { key: 'escalated', label: 'Escalated', lowIsGood: true },
  { key: 'avgFirstResponseSec', label: 'Avg first response', lowIsGood: true },
  { key: 'avgResolutionSec', label: 'Resolution time', lowIsGood: true },
  { key: 'slaAdherence', label: 'SLA adherence' },
];

export default function AgentTable({ agents }) {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  const [sort, setSort] = useState({ key: 'resolved', dir: 'desc' });
  const [page, setPage] = useState(1);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = agents.filter(
      (a) => (role === 'all' || a.role === role) && (!needle || `${a.name} ${a.role || ''}`.toLowerCase().includes(needle))
    );
    const dir = sort.dir === 'asc' ? 1 : -1;
    // missing values always sort last
    return list.sort((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      if (x == null || y == null) return (x == null) - (y == null);
      return x > y ? dir : x < y ? -dir : 0;
    });
  }, [agents, q, role, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * PAGE, current * PAGE);
  const maxResolved = Math.max(1, ...agents.map((a) => a.resolved));

  const toggleSort = (col) => {
    setPage(1);
    setSort((s) =>
      s.key === col.key ? { key: col.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: col.key, dir: col.lowIsGood || col.key === 'name' ? 'asc' : 'desc' }
    );
  };

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-space-md p-space-lg">
        <div>
          <h2 className="flex items-center gap-space-sm font-headline-md text-headline-md text-on-surface">
            Agent Performance &amp; Velocity
            <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
              {agents.length} on the team
            </span>
          </h2>
          <p className="font-body-sm text-body-sm text-secondary">Tickets credited to whoever reviewed or replied, otherwise the assignee</p>
        </div>
        <div className="flex flex-wrap items-center gap-space-sm">
          <label className="relative">
            <span className="sr-only">Filter agents</span>
            <Icon name="search" size={18} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Filter agent…"
              className="input w-52 pl-8"
            />
          </label>
          <Menu
            value={role}
            options={roleFilters(agents)}
            onChange={(v) => {
              setRole(v);
              setPage(1);
            }}
            align="right"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left">
          <thead className="border-y border-line bg-surface-container-low">
            <tr>
              {COLUMNS.map((col) => {
                const active = sort.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={`px-space-lg py-space-sm ${col.align === 'left' ? '' : 'text-right'}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(col)}
                      className={`inline-flex items-center gap-0.5 font-label-xs text-label-xs uppercase tracking-wider hover:text-on-surface ${
                        active ? 'text-on-surface' : 'text-secondary'
                      }`}
                    >
                      {col.label}
                      <Icon name={active && sort.dir === 'asc' ? 'arrow_upward' : 'arrow_downward'} size={14} className={active ? '' : 'opacity-0'} />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((a) => (
              <tr key={a.id} className="hover:bg-surface-container-low">
                <td className="px-space-lg py-space-md">
                  <div className="flex items-center gap-space-md">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ai-container font-label-sm text-label-sm font-semibold text-on-ai-container">
                      {initials(a.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-body-sm text-body-sm font-semibold text-on-surface">{a.name}</p>
                      <p className="font-label-sm text-label-sm text-secondary">{a.role}</p>
                    </div>
                  </div>
                </td>
                <td className="px-space-lg py-space-md">
                  <div className="flex items-center justify-end gap-space-sm">
                    <span className="tnum font-body-sm text-body-sm font-semibold text-on-surface">{a.resolved.toLocaleString()}</span>
                    <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-container-high">
                      <span className="block h-full rounded-full bg-primary-container" style={{ width: `${(a.resolved / maxResolved) * 100}%` }} />
                    </span>
                  </div>
                </td>
                <td className="tnum px-space-lg py-space-md text-right font-body-sm text-body-sm text-on-surface-variant">
                  <Icon name="auto_awesome" size={14} className="mr-1 align-[-2px] text-primary" />
                  {fmtPercent(a.draftUsage)}
                </td>
                <td className="tnum px-space-lg py-space-md text-right font-body-sm text-body-sm text-on-surface">{a.escalated}</td>
                <td className="tnum px-space-lg py-space-md text-right font-mono text-label-md text-on-surface-variant">{fmtDuration(a.avgFirstResponseSec)}</td>
                <td className="tnum px-space-lg py-space-md text-right font-mono text-label-md text-on-surface-variant">{fmtDuration(a.avgResolutionSec)}</td>
                <td className="px-space-lg py-space-md text-right">
                  {a.slaAdherence == null ? (
                    <span className="font-body-sm text-body-sm text-muted">—</span>
                  ) : (
                    <span
                      className={`tnum inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-label-sm text-label-sm font-semibold ${
                        a.slaAdherence >= 0.95 ? 'bg-success-container text-on-success-container' : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${a.slaAdherence >= 0.95 ? 'bg-success' : 'bg-warning'}`} />
                      {fmtPercent(a.slaAdherence)}
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={COLUMNS.length} className="px-space-lg py-space-xl text-center font-body-sm text-body-sm text-secondary">
                  No agents match “{q}”.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-space-md border-t border-line px-space-lg py-space-md">
        <span className="font-label-sm text-label-sm text-secondary">
          Showing {rows.length ? (current - 1) * PAGE + 1 : 0} to {Math.min(current * PAGE, rows.length)} of {rows.length} agents
        </span>
        <div className="flex items-center gap-space-sm">
          <button type="button" className="btn-ghost h-8 px-space-md" disabled={current <= 1} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <span className="tnum font-label-sm text-label-sm text-on-surface">
            {current} / {pages}
          </span>
          <button type="button" className="btn-secondary h-8 px-space-md" disabled={current >= pages} onClick={() => setPage(current + 1)}>
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
