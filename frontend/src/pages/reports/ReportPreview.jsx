import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Icon from '../../components/ui/Icon';
import Logo from '../../components/ui/Logo';
import useChartColors from '../../hooks/useChartColors';
import DeltaChip from '../../components/ui/DeltaChip';
import { fmtDuration, fmtPercent } from '../../lib/tickets';
import { issueCategory } from '../analytics/analyticsData';

const MIX_COLORS = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-other'];
const TAG_TONE = {
  high: 'bg-critical-container text-on-critical-container',
  medium: 'bg-ai-container text-on-ai-container',
  low: 'bg-surface-container-high text-on-surface-variant',
};

const dfmt = (d, o = { month: 'long', day: 'numeric' }) => new Date(d).toLocaleDateString([], o);

function Tile({ label, value, delta, goodWhen, accent }) {
  return (
    <div className="rounded-xl bg-surface-container-low p-space-md">
      <p className="font-label-xs text-label-xs uppercase tracking-wider text-secondary">{label}</p>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-space-sm">
        <span className={`tnum font-headline-lg text-headline-lg ${accent ? 'text-primary' : 'text-on-surface'}`}>{value}</span>
        {delta != null && <DeltaChip delta={delta} goodWhen={goodWhen} />}
      </div>
    </div>
  );
}

/** Top four categories plus "Other". */
function mixOf(totals) {
  const all = totals.reduce((n, c) => n + c.count, 0);
  if (!all) return [];
  const rest = totals.slice(4).reduce((n, c) => n + c.count, 0);
  const rows = totals.slice(0, 4).map((c) => ({ label: issueCategory(c.category), count: c.count }));
  if (rest) rows.push({ label: 'Other', count: rest });
  return rows.map((r) => ({ ...r, share: r.count / all }));
}

export default function ReportPreview({ report, onDownload, downloading }) {
  const c = useChartColors();
  const m = report.metrics;
  const k = m.kpis;
  const w = m.weekOverWeek;
  const trend = m.daily.map((d) => ({ label: d.date.slice(5), value: d.total ? Number(((d.autoResolved / d.total) * 100).toFixed(1)) : 0 }));
  const mix = mixOf(m.categoryTotals);

  return (
    <div className="flex flex-col gap-space-md">
      <div className="card flex items-center justify-between gap-space-md px-space-lg py-space-md">
        <h2 className="flex min-w-0 items-center gap-space-sm font-headline-sm text-headline-sm text-on-surface">
          <Icon name="description" size={20} className="text-primary" />
          <span className="truncate">Report preview</span>
        </h2>
        <button type="button" onClick={onDownload} disabled={!report.hasPdf || downloading} className="btn-secondary h-8 px-space-md">
          <Icon name="download" size={16} />
          Download PDF
        </button>
      </div>

      <article id="report-preview" className="card overflow-hidden">
        <div className="h-1.5 bg-primary-container" />
        <div className="flex flex-col gap-space-lg p-space-lg">
          <header className="flex flex-col gap-space-md">
            <div className="flex items-start justify-between gap-space-md">
              <div className="flex items-center gap-space-sm">
                <Logo className="h-8 w-8" />
                <span className="font-label-xs text-label-xs uppercase tracking-wider text-primary">SupportIQ executive report</span>
              </div>
              <div className="text-right">
                <span className="rounded border border-line px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-on-surface-variant">
                  Confidential
                </span>
                <p className="mt-1 font-label-sm text-label-sm text-secondary">Prepared for support leadership</p>
              </div>
            </div>
            <div>
              <h3 className="font-headline-xl text-headline-xl text-on-surface">{report.title}</h3>
              <p className="mt-1 font-label-md text-label-md text-secondary">
                {dfmt(report.periodStart)} – {dfmt(report.periodEnd, { month: 'long', day: 'numeric', year: 'numeric' })} · Generated{' '}
                {new Date(report.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
              </p>
            </div>
          </header>

          <section className="rounded-xl border border-ai-line bg-ai-container/60 p-space-md">
            <p className="flex items-center gap-1.5 font-label-xs text-label-xs uppercase tracking-wider text-on-ai-container">
              <Icon name="tips_and_updates" size={16} />
              Insights
            </p>
            <ul className="mt-space-sm flex list-disc flex-col gap-1 pl-5 font-body-md text-body-md text-on-surface">
              {report.insights.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>

          <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-2">
            <Tile label="Tickets analyzed" value={k.totalTickets.toLocaleString()} delta={w.totalTickets} goodWhen="neutral" />
            <Tile label="Auto-resolved rate" value={fmtPercent(k.autoResolvedRate)} delta={w.autoResolvedRate} goodWhen="up" accent />
            <Tile label="Avg first response" value={fmtDuration(k.avgFirstResponseSec)} delta={w.avgFirstResponseSec} goodWhen="down" />
            <Tile label="Avg resolution time" value={fmtDuration(k.avgResolutionSec)} delta={w.avgResolutionSec} goodWhen="down" />
            <Tile label="SLA breaches" value={k.slaBreaches.toLocaleString()} delta={w.slaBreaches} goodWhen="down" />
            <Tile label="AI accuracy" value={fmtPercent(k.aiAccuracy)} delta={w.aiAccuracy} goodWhen="up" />
          </div>

          <section>
            <h4 className="mb-space-sm font-headline-sm text-headline-sm text-on-surface">Auto-resolution rate per day</h4>
            <div className="h-32 rounded-xl bg-surface-container-low px-space-sm pt-space-sm" role="img" aria-label="Auto-resolution rate per day">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 6, right: 8, bottom: 0, left: 8 }}>
                  <XAxis dataKey="label" padding={{ left: 16, right: 16 }} tickLine={false} axisLine={false} tick={{ fill: c.secondary, fontSize: 11 }} minTickGap={16} />
                  <YAxis hide domain={[0, 'dataMax + 5']} />
                  <Tooltip
                    formatter={(v) => [`${v}%`, 'Auto-resolved']}
                    contentStyle={{ background: c['surface-container-lowest'], border: `1px solid ${c.line}`, borderRadius: 8, fontSize: 12 }}
                    itemStyle={{ color: c['on-surface'] }}
                    labelStyle={{ color: c.secondary }}
                  />
                  <Area type="monotone" dataKey="value" stroke={c['chart-1']} strokeWidth={2} fill={c['chart-1']} fillOpacity={0.18} activeDot={{ r: 4, stroke: c['surface-container-lowest'], strokeWidth: 2 }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {mix.length > 0 && (
            <section>
              <h4 className="font-label-md text-label-md font-semibold text-on-surface">Inquiry mix</h4>
              <div className="mt-space-sm flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                {mix.map((x, i) => (
                  <span key={x.label} style={{ width: `${x.share * 100}%`, background: c[MIX_COLORS[i]] }} />
                ))}
              </div>
              <ul className="mt-space-sm flex flex-wrap gap-x-space-lg gap-y-1">
                {mix.map((x, i) => (
                  <li key={x.label} className="flex items-center gap-1.5 font-label-sm text-label-sm text-on-surface-variant">
                    <span className="h-2 w-2 rounded-full" style={{ background: c[MIX_COLORS[i]] }} />
                    {x.label} <span className="tnum text-on-surface">{Math.round(x.share * 100)}%</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {m.measures.length > 0 && (
            <section>
              <h4 className="flex items-center gap-1.5 font-headline-sm text-headline-sm text-on-surface">
                <Icon name="lightbulb" size={18} className="text-primary" />
                Recommended measures
              </h4>
              <ul className="mt-space-sm flex flex-col gap-space-sm">
                {m.measures.map((r) => (
                  <li key={r.issue} className="flex items-start gap-space-md rounded-xl bg-surface-container-low p-space-md">
                    <span className={`shrink-0 rounded px-2 py-0.5 font-label-sm text-label-sm font-semibold capitalize ${TAG_TONE[r.priority]}`}>{r.priority}</span>
                    <span className="font-body-sm text-body-sm text-on-surface">
                      <span className="font-semibold">{r.issue}</span> ({r.count}): {r.text}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <footer className="border-t border-line pt-space-md font-label-sm text-label-sm text-muted">
            SupportIQ · Escalation rate {fmtPercent(k.escalationRate)}
            {report.emailedAt ? ` · Emailed to ${report.emailedTo.join(', ')}` : ' · Not emailed'}
            {report.emailError ? ` (email failed: ${report.emailError})` : ''}
          </footer>
        </div>
      </article>
    </div>
  );
}
