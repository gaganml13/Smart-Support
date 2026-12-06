import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useChartColors from '../../hooks/useChartColors';
import { TREND_SERIES } from './analyticsData';

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((n, p) => n + (p.value || 0), 0);
  return (
    <div className="min-w-44 rounded-lg border border-line bg-surface-container-lowest px-space-md py-space-sm shadow-overlay">
      <div className="mb-1 flex items-baseline justify-between gap-space-md">
        <span className="font-label-md text-label-md font-semibold text-on-surface">{label}</span>
        <span className="tnum font-label-sm text-label-sm font-semibold text-primary">{total} total</span>
      </div>
      {/* top series first, matching the stack */}
      {[...payload].reverse().map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-space-md font-label-sm text-label-sm">
          <span className="flex items-center gap-1.5 text-on-surface-variant">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="tnum text-on-surface">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Stacked area of tickets per bucket by category, with a table view for exact numbers. */
export default function TrendChart({ data }) {
  const c = useChartColors();
  const [view, setView] = useState('chart');
  const denseX = data.length > 14;

  return (
    <div>
      <div className="mb-space-md flex flex-wrap items-center justify-between gap-space-md">
        <ul className="flex flex-wrap gap-x-space-lg gap-y-1" aria-label="Legend">
          {TREND_SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5 font-label-sm text-label-sm text-on-surface-variant">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: c[s.color] }} />
              {s.label}
            </li>
          ))}
        </ul>
        <div className="flex rounded-lg bg-surface-container-high p-0.5" role="group" aria-label="View">
          {['chart', 'table'].map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded-md px-2.5 py-1 font-label-sm text-label-sm capitalize ${
                view === v ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-secondary hover:text-on-surface'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {view === 'chart' ? (
        <div className="h-72" role="img" aria-label="Stacked area chart of tickets over time by category">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid vertical={false} stroke={c.line} />
              <XAxis
                dataKey="label"
                padding={{ left: 12, right: 12 }}
                tickLine={false}
                axisLine={false}
                tick={{ fill: c.secondary, fontSize: 11 }}
                interval={denseX ? 'preserveStartEnd' : 0}
                minTickGap={16}
              />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: c.secondary, fontSize: 11 }} width={44} />
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: c.outline, strokeDasharray: '3 3' }} />
              {TREND_SERIES.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stackId="1"
                  stroke={c[s.color]}
                  strokeWidth={2}
                  fill={c[s.color]}
                  fillOpacity={c.dark ? 0.28 : 0.18}
                  activeDot={{ r: 4, stroke: c['surface-container-lowest'], strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="max-h-72 overflow-auto rounded-lg border border-line">
          <table className="w-full text-left font-body-sm text-body-sm">
            <thead className="sticky top-0 bg-surface-container-low">
              <tr>
                <th className="px-space-md py-space-sm font-label-sm text-label-sm text-secondary">Period</th>
                {TREND_SERIES.map((s) => (
                  <th key={s.key} className="px-space-md py-space-sm text-right font-label-sm text-label-sm text-secondary">
                    {s.label}
                  </th>
                ))}
                <th className="px-space-md py-space-sm text-right font-label-sm text-label-sm text-secondary">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((row) => (
                <tr key={row.label}>
                  <td className="px-space-md py-1.5 text-on-surface">{row.label}</td>
                  {TREND_SERIES.map((s) => (
                    <td key={s.key} className="tnum px-space-md py-1.5 text-right text-on-surface-variant">
                      {row[s.key]}
                    </td>
                  ))}
                  <td className="tnum px-space-md py-1.5 text-right font-semibold text-on-surface">
                    {TREND_SERIES.reduce((n, s) => n + row[s.key], 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
