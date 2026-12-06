import Icon from '../../components/ui/Icon';

const fmtNext = (d) =>
  d ? new Date(d).toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

/** The server's fixed delivery schedule (backend/src/jobs/reportGenerator.js). */
export default function ScheduleCard({ schedule }) {
  if (!schedule) return <div className="card h-48 animate-pulse" />;
  const rows = [
    ['Weekly report', 'Every Monday 09:00 · previous week', schedule.next.weekly],
    ['Monthly report', '1st of the month 09:00 · previous month', schedule.next.monthly],
  ];
  return (
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-space-md border-b border-line bg-surface-container-low px-space-lg py-space-md">
        <h2 className="flex items-center gap-space-sm font-headline-sm text-headline-sm text-on-surface">
          <Icon name="schedule_send" size={20} className="text-primary" />
          Automated Delivery &amp; Schedule
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest px-3 py-1 font-label-sm text-label-sm text-on-surface dark:border dark:border-line">
          <span className={`h-1.5 w-1.5 rounded-full ${schedule.enabled ? 'bg-success' : 'bg-outline'}`} />
          {schedule.enabled ? 'Active' : 'Turned off on the server'} · {schedule.timezone}
        </span>
      </header>
      <div className="flex flex-col gap-space-md p-space-lg">
        <dl className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
          {rows.map(([name, rule, next]) => (
            <div key={name} className="rounded-lg bg-surface-container-low p-space-md">
              <dt className="font-label-md text-label-md font-semibold text-on-surface">{name}</dt>
              <dd className="font-body-sm text-body-sm text-secondary">{rule}</dd>
              <dd className="mt-1 font-label-sm text-label-sm text-primary">Next: {fmtNext(next)}</dd>
            </div>
          ))}
        </dl>
        <p className="font-body-sm text-body-sm text-secondary">
          PDF emailed to managers: <span className="text-on-surface">{schedule.recipients.join(', ') || 'no active manager accounts'}</span>
        </p>
      </div>
    </section>
  );
}
