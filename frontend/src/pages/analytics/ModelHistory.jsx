import { useCallback, useEffect, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useChartColors from '../../hooks/useChartColors';
import { mlApi } from '../../lib/api';

const pct = (v) => `${(v * 100).toFixed(1)}%`;
const day = (d) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const v = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-surface-container-lowest px-space-md py-space-sm shadow-overlay">
      <p className="tnum font-label-md text-label-md font-semibold text-on-surface">
        {v.label} · {pct(v.accuracy)}
      </p>
      <p className="font-label-sm text-label-sm text-secondary">
        {day(v.date)} · {v.corrections} corrections
      </p>
    </div>
  );
}

function lastRunText(run) {
  if (!run) return 'No weekly retrain has run yet.';
  const when = `Last retrain ${day(run.createdAt)}`;
  if (run.status === 'failed') return `${when} failed; it will be retried.`;
  if (run.status === 'skipped') return `${when}: no new corrections.`;
  return run.accepted
    ? `${when}: version ${run.version} went live.`
    : `${when}: kept the current model (new one scored ${pct(run.accuracy)} vs ${pct(run.previousAccuracy)}).`;
}

/** Classifier accuracy per model version; independent of the page's date range. */
export default function ModelHistory() {
  const c = useChartColors();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    mlApi
      .modelHistory()
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const versions = (data?.versions || []).map((v) => ({ ...v, label: `v${v.version}` }));
  const values = versions.map((v) => v.accuracy);
  // a line does not need a zero baseline; pad to whole 5% steps so small gains stay readable
  const low = values.length ? Math.max(0, Math.floor((Math.min(...values) - 0.02) * 20) / 20) : 0;
  const high = values.length ? Math.min(1, Math.ceil((Math.max(...values) + 0.02) * 20) / 20) : 1;
  const current = versions.find((v) => v.version === data?.currentVersion);

  return (
    <section aria-label="AI accuracy over versions" className="card flex flex-col gap-space-md p-space-lg">
      <div className="flex flex-wrap items-baseline justify-between gap-space-sm">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface">AI accuracy over versions</h2>
          <p className="font-body-sm text-body-sm text-secondary">Classifier accuracy on the held-out test set</p>
        </div>
        {current && (
          <p className="tnum font-label-md text-label-md text-on-surface">
            Live: {current.label} · {pct(current.accuracy)}
          </p>
        )}
      </div>

      {error ? (
        <div role="alert" className="flex items-center justify-between gap-space-md">
          <span className="font-body-sm text-body-sm text-secondary">Couldn’t load model history: {error}</span>
          <button type="button" onClick={load} className="btn-ghost h-8">
            Retry
          </button>
        </div>
      ) : !data ? (
        <div className="h-40 animate-pulse rounded-lg bg-surface-container-low" />
      ) : !versions.length ? (
        <p className="font-body-sm text-body-sm text-secondary">No model has been trained yet.</p>
      ) : (
        <>
          <div className="h-40" role="img" aria-label={versions.map((v) => `${v.label} ${pct(v.accuracy)}`).join(', ')}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={versions} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke={c.line} />
                <XAxis dataKey="label" padding={{ left: 16, right: 16 }} tickLine={false} axisLine={false} tick={{ fill: c.secondary, fontSize: 11 }} minTickGap={12} />
                <YAxis domain={[low, high]} tickFormatter={(v) => `${+(v * 100).toFixed(2)}%`} tickLine={false} axisLine={false} tick={{ fill: c.secondary, fontSize: 11 }} width={48} />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: c.outline, strokeDasharray: '3 3' }} />
                <Line
                  dataKey="accuracy"
                  stroke={c['chart-1']}
                  strokeWidth={2}
                  dot={{ r: 4, fill: c['chart-1'], stroke: c['surface-container-lowest'], strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <details className="font-label-sm text-label-sm text-secondary">
            <summary className="cursor-pointer">Table view</summary>
            <table className="mt-space-sm w-full text-left">
              <thead>
                <tr>
                  <th className="py-1">Version</th>
                  <th>Date</th>
                  <th className="text-right">Corrections</th>
                  <th className="text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="text-on-surface">
                {versions.map((v) => (
                  <tr key={v.version} className="border-t border-line">
                    <td className="py-1">{v.label}</td>
                    <td>{day(v.date)}</td>
                    <td className="tnum text-right">{v.corrections}</td>
                    <td className="tnum text-right">{pct(v.accuracy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
      {data && !error && <p className="border-t border-line pt-space-sm font-label-sm text-label-sm text-secondary">{lastRunText(data.lastRun)}</p>}
    </section>
  );
}
