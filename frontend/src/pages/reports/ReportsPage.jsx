import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../../components/ui/Icon';
import { useToast } from '../../components/ui/Toaster';
import { reportsApi } from '../../lib/api';
import { fmtPercent, saveBlob } from '../../lib/tickets';
import ReportPreview from './ReportPreview';
import ScheduleCard from './ScheduleCard';

const PAGE = 4;
const KIND = { weekly: 'Weekly', monthly: 'Monthly', on_demand: 'On-demand' };
const TYPE_BADGE = {
  weekly: 'bg-surface-container-high text-on-surface-variant',
  monthly: 'bg-ai-container text-on-ai-container',
  on_demand: 'bg-warning-container text-on-warning-container',
};
const TABS = [
  { value: 'all', label: 'All reports' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'on_demand', label: 'On-demand' },
];

const dfmt = (d, o = { month: 'short', day: 'numeric' }) => new Date(d).toLocaleDateString([], o);
const period = (r) => `${dfmt(r.periodStart)} – ${dfmt(r.periodEnd, { month: 'short', day: 'numeric', year: 'numeric' })}`;

function ReportItem({ report, selected, latest, downloading, onSelect, onDownload }) {
  const k = report.metrics.kpis;
  return (
    <li
      className={`flex flex-col gap-space-sm rounded-xl p-space-lg transition-colors ${
        selected ? 'bg-ai-container/70 ring-1 ring-ai-line' : 'bg-surface-container-lowest shadow-sm hover:bg-surface-container-low dark:border dark:border-line'
      }`}
    >
      <div className="flex flex-wrap items-center gap-space-sm">
        <span className={`rounded-full px-2.5 py-0.5 font-label-sm text-label-sm font-semibold ${selected ? 'bg-primary-container text-on-primary' : TYPE_BADGE[report.type]}`}>
          {KIND[report.type]}
        </span>
        <span className="font-label-sm text-label-sm text-secondary">{period(report)}</span>
        {latest && <span className="rounded-full bg-success-container px-2 py-0.5 font-label-sm text-label-sm text-on-success-container">Latest</span>}
      </div>
      <button type="button" onClick={onSelect} aria-pressed={selected} className="text-left font-body-lg text-body-lg text-on-surface hover:underline focus-visible:underline focus-visible:outline-none">
        {report.insights[0] || report.title}
      </button>
      <p className="font-label-sm text-label-sm text-secondary">
        Generated {new Date(report.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ·{' '}
        {k.totalTickets.toLocaleString()} tickets · {fmtPercent(k.autoResolvedRate)} auto-resolved
        {report.emailedAt ? ' · emailed' : ''}
      </p>
      <div>
        <button type="button" onClick={onDownload} disabled={!report.hasPdf || downloading} className="btn-secondary h-8 px-space-md">
          <Icon name="download" size={16} />
          {downloading ? 'Downloading…' : 'PDF'}
        </button>
      </div>
    </li>
  );
}

export default function ReportsPage() {
  const { show } = useToast();
  const [reports, setReports] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);

  const load = useCallback(
    () =>
      reportsApi
        .list({ limit: 100 })
        .then((res) => {
          setReports(res.items);
          setSchedule(res.schedule);
          setError(null);
          return res.items;
        })
        .catch((err) => setError(err.message)),
    []
  );

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (reports || []).filter(
      (r) =>
        (tab === 'all' || r.type === tab) &&
        (!needle ||
          `${r.title} ${r.insights.join(' ')} ${dfmt(r.periodStart, { month: 'long', day: 'numeric', year: 'numeric' })} ${dfmt(r.periodEnd, { month: 'long', year: 'numeric' })}`
            .toLowerCase()
            .includes(needle))
    );
  }, [reports, tab, q]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * PAGE, current * PAGE);
  const selected = reports?.find((r) => r._id === selectedId) || reports?.[0];
  const count = (type) => (reports || []).filter((r) => type === 'all' || r.type === type).length;

  const download = async (report) => {
    setDownloadingId(report._id);
    try {
      saveBlob(await reportsApi.download(report._id), `supportiq-${report.type}-${new Date(report.periodStart).toLocaleDateString('en-CA')}.pdf`);
    } catch (err) {
      show({ message: err.status === 404 ? 'That PDF is no longer on the server. Generate the report again.' : err.message, tone: 'error', duration: 6000 });
    } finally {
      setDownloadingId(null);
    }
  };

  const generate = async () => {
    setGenerating(true);
    try {
      const report = await reportsApi.generate({ type: 'on_demand' });
      await load();
      setSelectedId(report._id);
      setTab('all');
      setQ('');
      setPage(1);
      show({ message: 'Report generated for the last 7 days', tone: 'success' });
    } catch (err) {
      show({ message: `Couldn’t generate the report: ${err.message}`, tone: 'error', duration: 7000 });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex flex-col gap-space-xl px-margin pb-space-xl pt-space-lg md:px-space-xl">
      <div className="flex flex-wrap items-start justify-between gap-space-md">
        <div>
          <h1 className="font-headline-lg text-headline-lg tracking-tight text-on-surface">Executive &amp; Operational Reports</h1>
          <p className="mt-1 max-w-2xl font-body-md text-body-md text-secondary">
            Weekly and monthly PDF briefs with KPIs, charts, insights and recommended measures.
          </p>
        </div>
        <button type="button" onClick={generate} disabled={generating || !reports} className="btn-primary h-10">
          <Icon name={generating ? 'progress_activity' : 'note_add'} size={18} className={generating ? 'animate-spin' : ''} />
          {generating ? 'Generating…' : 'Generate on-demand report'}
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-space-md rounded-xl border border-critical-line bg-critical-container px-space-lg py-space-md text-on-critical-container">
          <span className="font-body-sm text-body-sm">Couldn’t load reports: {error}</span>
          <button type="button" onClick={load} className="btn-ghost h-8 text-on-critical-container">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-space-xl xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        <div className="flex min-w-0 flex-col gap-space-lg">
          {(schedule || !error) && <ScheduleCard schedule={schedule} />}

          <div className="flex flex-wrap items-center gap-space-sm">
            <div role="tablist" aria-label="Report type" className="flex flex-wrap gap-space-xs">
              {TABS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.value}
                  onClick={() => {
                    setTab(t.value);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 font-label-md text-label-md transition-colors ${
                    tab === t.value ? 'bg-primary-container text-on-primary' : 'text-secondary hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  {t.label} ({count(t.value)})
                </button>
              ))}
            </div>
            <label className="relative ml-auto min-w-56 flex-1 sm:max-w-xs">
              <span className="sr-only">Search reports</span>
              <Icon name="search" size={18} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by date or keyword…"
                className="input pl-8"
              />
            </label>
          </div>

          {!reports ? (
            !error && <div className="card h-40 animate-pulse" />
          ) : (
            <>
              <ul className="flex flex-col gap-space-md">
                {shown.map((r) => (
                  <ReportItem
                    key={r._id}
                    report={r}
                    latest={r._id === reports[0]._id}
                    selected={r._id === selected?._id}
                    downloading={downloadingId === r._id}
                    onSelect={() => setSelectedId(r._id)}
                    onDownload={() => download(r)}
                  />
                ))}
                {!shown.length && (
                  <li className="card px-space-lg py-space-xl text-center font-body-md text-body-md text-secondary">
                    {reports.length ? 'No reports match.' : 'No reports yet. Generate one now, or wait for the next scheduled run.'}
                  </li>
                )}
              </ul>
              {pages > 1 && (
                <nav aria-label="Pages" className="card flex items-center justify-between gap-space-md px-space-lg py-space-md">
                  <button type="button" className="btn-ghost h-8" disabled={current <= 1} onClick={() => setPage(current - 1)}>
                    Previous
                  </button>
                  <span className="tnum font-body-sm text-body-sm text-secondary">
                    Page {current} of {pages} · {filtered.length} reports
                  </span>
                  <button type="button" className="btn-ghost h-8" disabled={current >= pages} onClick={() => setPage(current + 1)}>
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </div>

        {selected && (
          <div className="xl:sticky xl:top-20">
            <ReportPreview report={selected} onDownload={() => download(selected)} downloading={downloadingId === selected._id} />
          </div>
        )}
      </div>
    </div>
  );
}
