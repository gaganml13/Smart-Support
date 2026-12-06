import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import Icon from '../../components/ui/Icon';
import DeltaChip from '../../components/ui/DeltaChip';
import useChartColors from '../../hooks/useChartColors';
import { analyticsApi } from '../../lib/api';
import { SOURCE_META, fmtDuration, fmtPercent, saveBlob, timeAgo } from '../../lib/tickets';
import AgentTable from './AgentTable';
import ModelHistory from './ModelHistory';
import TrendChart from './TrendChart';
import { RANGES, issueCategory, rangeParams, toTrend } from './analyticsData';

// ---------------------------------------------------------------- KPIs

function kpiCards({ kpis: k, weekOverWeek: w, currentWeek }) {
  return [
    { label: 'Total tickets', display: k.totalTickets.toLocaleString(), delta: w.totalTickets, goodWhen: 'neutral', sub: `${currentWeek.totalTickets.toLocaleString()} in the last 7 days`, icon: 'equalizer' },
    { label: 'Auto-resolved', display: fmtPercent(k.autoResolvedRate), delta: w.autoResolvedRate, goodWhen: 'up', sub: `${k.autoResolved.toLocaleString()} without human touch`, icon: 'auto_awesome', accent: true },
    { label: 'Avg first response', display: fmtDuration(k.avgFirstResponseSec), delta: w.avgFirstResponseSec, goodWhen: 'down', sub: 'ticket created to first reply', icon: 'bolt' },
    { label: 'Avg resolution time', display: fmtDuration(k.avgResolutionSec), delta: w.avgResolutionSec, goodWhen: 'down', sub: 'ticket created to resolved', icon: 'speed' },
    { label: 'Escalation rate', display: fmtPercent(k.escalationRate), delta: w.escalationRate, goodWhen: 'down', sub: `${k.escalated.toLocaleString()} escalated`, icon: 'priority_high' },
    { label: 'SLA breaches', display: k.slaBreaches.toLocaleString(), delta: w.slaBreaches, goodWhen: 'down', sub: 'resolved late or overdue', icon: 'timer_off' },
    { label: 'AI accuracy', display: fmtPercent(k.aiAccuracy), delta: w.aiAccuracy, goodWhen: 'up', sub: `${k.corrected} of ${k.classified} categories corrected`, icon: 'thumb_up', accent: true },
  ];
}

function KpiCard({ kpi }) {
  return (
    <div data-kpi={kpi.label} className="card flex flex-col gap-space-sm p-space-lg">
      <div className="flex items-start justify-between gap-space-sm">
        <span className="font-label-xs text-label-xs uppercase tracking-wider text-secondary">{kpi.label}</span>
        {kpi.delta != null && <DeltaChip delta={kpi.delta} goodWhen={kpi.goodWhen} />}
      </div>
      <span className={`tnum font-headline-xl text-headline-xl ${kpi.accent ? 'text-primary' : 'text-on-surface'}`}>{kpi.display}</span>
      <span className="mt-auto flex items-center gap-1 border-t border-line pt-space-sm font-label-sm text-label-sm text-secondary">
        <Icon name={kpi.icon} size={15} className="text-primary" />
        {kpi.sub}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- insights

const TONE = {
  warning: { box: 'bg-warning-container/60 border-warning-line', dot: 'bg-warning', label: 'text-on-warning-container' },
  success: { box: 'bg-success-container/60 border-success-line', dot: 'bg-success', label: 'text-on-success-container' },
  primary: { box: 'bg-ai-container/60 border-ai-line', dot: 'bg-primary-container', label: 'text-on-ai-container' },
  neutral: { box: 'bg-surface-container-low border-line', dot: 'bg-outline', label: 'text-on-surface-variant' },
};

function Insights({ insights, measures }) {
  return (
    <aside className="card flex flex-col gap-space-md p-space-lg">
      <h2 className="flex items-center gap-space-sm font-headline-sm text-headline-sm text-on-surface">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ai-container text-on-ai-container">
          <Icon name="psychology" size={18} />
        </span>
        Insights
      </h2>
      {insights.map((i) => {
        const t = TONE[i.tone] || TONE.neutral;
        return (
          <div key={i.text} className={`rounded-xl border p-space-md ${t.box}`}>
            <p className={`flex items-center gap-1.5 font-label-xs text-label-xs uppercase tracking-wider ${t.label}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />
              {i.label}
            </p>
            <p className="mt-1 font-body-sm text-body-sm text-on-surface">{i.text}</p>
          </div>
        );
      })}
      {measures.length > 0 && (
        <div className="rounded-xl border border-ai-line p-space-md">
          <p className="flex items-center gap-1.5 font-label-md text-label-md font-semibold text-primary">
            <Icon name="auto_fix_high" size={16} />
            Recommended measures
          </p>
          <ul className="mt-space-sm flex flex-col gap-space-sm">
            {measures.map((m) => (
              <li key={m.issue} className="font-body-sm text-body-sm text-on-surface">
                <span className="font-semibold">{m.issue}:</span> {m.text}
              </li>
            ))}
          </ul>
          <Link to="/alerts" className="mt-space-sm inline-flex items-center gap-0.5 font-label-sm text-label-sm font-semibold text-primary hover:underline">
            Check active spikes
            <Icon name="arrow_forward" size={14} />
          </Link>
        </div>
      )}
    </aside>
  );
}

// ---------------------------------------------------------------- issues + sources

function TopIssues({ issues, longTail }) {
  const max = Math.max(1, ...issues.map((i) => i.count));
  return (
    <section className="card flex flex-col gap-space-md p-space-lg">
      <div>
        <h2 className="font-headline-sm text-headline-sm text-on-surface">Top 5 Recurring Issues</h2>
        <p className="font-body-sm text-body-sm text-secondary">Ranked by volume, from ticket keywords</p>
      </div>
      {!issues.length && <p className="font-body-sm text-body-sm text-secondary">No keyword has come up twice in this period.</p>}
      <ol className="flex flex-col gap-space-md">
        {issues.map((issue, i) => (
          <li key={issue.keyword} title={issue.example}>
            <div className="flex items-baseline justify-between gap-space-sm">
              <span className="min-w-0 truncate font-body-sm text-body-sm text-on-surface">
                {i + 1}. {issue.label}
              </span>
              <span className="tnum shrink-0 font-mono text-label-sm text-secondary">
                {issue.count} ({fmtPercent(issue.share)})
              </span>
            </div>
            <div className="mt-1 flex items-center gap-space-sm">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-high">
                <span className="block h-full rounded-full bg-primary-container" style={{ width: `${(issue.count / max) * 100}%`, opacity: 1 - i * 0.15 }} />
              </span>
              <span className="w-28 shrink-0 truncate text-right font-label-sm text-label-sm text-muted">{issueCategory(issue.category)}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-auto border-t border-line pt-space-sm font-label-sm text-label-sm text-secondary">
        {longTail.toLocaleString()} tickets outside these issues
      </p>
    </section>
  );
}

const sourceLabel = (key) => SOURCE_META[key]?.label || key;

function Sources({ sources }) {
  const c = useChartColors();
  const total = sources.reduce((n, s) => n + s.count, 0);
  // colour follows the channel, not its rank
  const color = (key) => (key === 'email' ? c['chart-1'] : c['chart-2']);
  const share = (n) => (total ? Math.round((n / total) * 100) : 0);
  const data = sources.map((s) => ({ ...s, label: sourceLabel(s.key) }));
  return (
    <section className="card flex flex-col gap-space-md p-space-lg">
      <div>
        <h2 className="font-headline-sm text-headline-sm text-on-surface">Ticket Sources</h2>
        <p className="font-body-sm text-body-sm text-secondary">Volume by intake channel</p>
      </div>
      <div className="flex flex-1 flex-wrap items-center justify-center gap-space-xl">
        <div className="relative h-40 w-40" role="img" aria-label={data.map((s) => `${s.label} ${share(s.count)}%`).join(', ')}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="count" nameKey="label" innerRadius="72%" outerRadius="100%" paddingAngle={data.length > 1 ? 2 : 0} stroke={c['surface-container-lowest']} strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive={false}>
                {data.map((s) => (
                  <Cell key={s.key} fill={color(s.key)} />
                ))}
              </Pie>
              <Tooltip
                formatter={(v, n) => [`${v} (${share(v)}%)`, n]}
                contentStyle={{ background: c['surface-container-lowest'], border: `1px solid ${c.line}`, borderRadius: 8, fontSize: 12 }}
                itemStyle={{ color: c['on-surface'] }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="tnum font-headline-md text-headline-md text-on-surface">{total.toLocaleString()}</span>
            <span className="font-label-sm text-label-sm text-secondary">Total</span>
          </div>
        </div>
        <ul className="flex flex-col gap-space-sm">
          {data.map((s) => (
            <li key={s.key} className="flex items-center gap-space-md font-body-sm text-body-sm">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: color(s.key) }} />
              <span className="w-20 text-on-surface">{s.label}</span>
              <span className="tnum font-mono text-label-sm text-secondary">{share(s.count)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- CSV export

// Quote when needed, and stop spreadsheet apps treating user text as a formula
const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+@\t\r]/.test(s) || /^-(?!\d)/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function exportCsv(data, range) {
  const lines = [
    ['SupportIQ analytics', range.label],
    [],
    ['Metric', 'Value', 'Week over week'],
    ...kpiCards(data).map((k) => [k.label, k.display, k.delta == null ? '' : `${(k.delta * 100).toFixed(1)}%`]),
    [],
    ['Top issue', 'Category', 'Tickets'],
    ...data.topIssues.map((i) => [i.label, issueCategory(i.category), i.count]),
    [],
    ['Agent', 'Role', 'Resolved', 'AI draft usage', 'Escalated', 'Avg first response', 'Resolution time', 'SLA adherence'],
    ...data.agents.map((a) => [a.name, a.role, a.resolved, fmtPercent(a.draftUsage), a.escalated, fmtDuration(a.avgFirstResponseSec), fmtDuration(a.avgResolutionSec), fmtPercent(a.slaAdherence)]),
  ];
  saveBlob(
    new Blob([lines.map((l) => l.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }),
    `supportiq-analytics-${range.value}-${new Date().toISOString().slice(0, 10)}.csv`
  );
}

// ---------------------------------------------------------------- page

export default function AnalyticsPage() {
  const [range, setRange] = useState(RANGES[0]);
  const [result, setResult] = useState(null); // { range, data }
  const [error, setError] = useState(null);
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    analyticsApi
      .get(rangeParams(range))
      .then((data) => {
        if (mine !== seq.current) return;
        setResult({ range, data });
        setError(null);
      })
      .catch((err) => mine === seq.current && setError(err.message));
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const data = result?.data;
  const shown = result?.range;
  const loading = !error && shown !== range;

  return (
    <div className="flex flex-col gap-space-xl px-margin pb-space-xl pt-space-lg md:px-space-xl">
      <div className="flex flex-wrap items-start justify-between gap-space-md">
        <div>
          <h1 className="font-headline-lg text-headline-lg tracking-tight text-on-surface">Team &amp; System Analytics</h1>
          <p className="mt-1 max-w-2xl font-body-md text-body-md text-secondary">
            Operational performance, AI efficiency and quality, for tickets created in the selected period. Change badges
            compare the last 7 days with the 7 before.
            {data && <span className="text-muted"> Updated {timeAgo(data.generatedAt)}.</span>}
          </p>
        </div>
        <div className="flex flex-col items-end gap-space-sm">
          <div role="group" aria-label="Date range" className="flex rounded-lg bg-surface-container-high p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                aria-pressed={range === r}
                onClick={() => {
                  setError(null);
                  setRange(r);
                }}
                className={`rounded-md px-3 py-1.5 font-label-md text-label-md transition-colors ${
                  range === r ? 'bg-surface-container-lowest text-primary shadow-sm' : 'text-secondary hover:text-on-surface'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn-secondary" disabled={!data || loading} onClick={() => exportCsv(data, shown)}>
            <Icon name="download" size={18} />
            Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-space-md rounded-xl border border-critical-line bg-critical-container px-space-lg py-space-md text-on-critical-container">
          <span className="font-body-sm text-body-sm">Couldn’t load analytics: {error}</span>
          <button type="button" onClick={() => { setError(null); load(); }} className="btn-ghost h-8 text-on-critical-container">
            Retry
          </button>
        </div>
      )}

      {!data ? (
        !error && (
          <div className="grid grid-cols-2 gap-space-md lg:grid-cols-4">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="card h-36 animate-pulse" />
            ))}
          </div>
        )
      ) : (
        <div aria-busy={loading} className={`flex flex-col gap-space-xl transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-4">
            {kpiCards(data).map((k) => (
              <KpiCard key={k.label} kpi={k} />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-space-lg">
              <section className="card p-space-lg">
                <h2 className="font-headline-sm text-headline-sm text-on-surface">Tickets Over Time by Category</h2>
                <p className="mb-space-md font-body-sm text-body-sm text-secondary">
                  {shown.label}, per {shown.bucket > 1 ? 'week' : 'day'}
                </p>
                <TrendChart data={toTrend(data.daily, shown)} />
              </section>
              <div className="grid grid-cols-1 gap-space-lg md:grid-cols-2">
                <TopIssues issues={data.topIssues} longTail={data.longTail} />
                <Sources sources={data.sources} />
              </div>
            </div>
            <Insights insights={data.insights} measures={data.measures} />
          </div>

          <AgentTable key={shown.value} agents={data.agents} />

          <ModelHistory />
        </div>
      )}
    </div>
  );
}
