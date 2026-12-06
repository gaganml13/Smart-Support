import Icon from '../../components/ui/Icon';

const DAILY_TARGET = Number(import.meta.env.VITE_DAILY_RESOLVE_TARGET) || 25;

// "Metric pulse cards" from the inbox screens; zero states follow inbox_empty_state_inbox_zero
function Card({ label, value, valueClass = 'text-on-surface', badge, caption, captionClass = 'text-secondary', iconBox, children }) {
  return (
    <div className="card relative flex items-start justify-between overflow-hidden p-space-lg">
      <div className="flex min-w-0 flex-col">
        <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">{label}</span>
        <div className="mt-1 flex items-baseline gap-2">
          <span className={`tnum font-headline-xl text-headline-xl ${valueClass}`}>{value ?? '–'}</span>
          {badge}
        </div>
        <span className={`mt-1 font-body-sm text-body-sm ${captionClass}`}>{caption}</span>
      </div>
      {iconBox}
      {children}
    </div>
  );
}

const Badge = ({ className, children }) => (
  <span className={`rounded-full px-1.5 py-0.5 font-label-xs text-label-xs font-medium ${className}`}>{children}</span>
);

const IconBox = ({ name, className }) => (
  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${className}`}>
    <Icon name={name} />
  </div>
);

function Ring({ value, done }) {
  const pct = Math.min(100, Math.round(((value || 0) / DAILY_TARGET) * 100));
  const c = 2 * Math.PI * 14; // 88
  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center self-center" role="img" aria-label={`${pct}% of daily target`}>
      <svg className="h-12 w-12 -rotate-90" viewBox="0 0 36 36">
        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-surface-container-high" />
        <circle
          cx="18"
          cy="18"
          r="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className={`transition-[stroke-dashoffset] duration-700 ${done ? 'text-success' : 'text-primary-container'}`}
        />
      </svg>
      <span className={`tnum absolute font-label-xs text-label-xs font-semibold ${done ? 'text-on-success-container' : 'text-primary'}`}>
        {pct}%
      </span>
    </div>
  );
}

export default function StatCards({ summary }) {
  const s = summary || {};
  const done = summary && s.resolvedToday >= DAILY_TARGET;
  const pending = (n) => (summary ? n : null);

  return (
    <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
      <Card
        label="New"
        value={pending(s.new)}
        badge={summary && s.new === 0 && <Badge className="bg-success-container text-on-success-container">All caught up</Badge>}
        caption={summary && s.new === 0 ? 'No tickets awaiting triage' : 'Awaiting first triage'}
        iconBox={
          s.new === 0 && summary ? (
            <IconBox name="done_all" className="bg-success-container text-success" />
          ) : (
            <IconBox name="mark_email_unread" className="bg-secondary-fixed/50 text-primary dark:bg-ai-container dark:text-on-ai-container" />
          )
        }
      />
      <Card
        label="Pending Approval"
        value={pending(s.pending_approval)}
        badge={
          summary && (
            <Badge className="bg-primary-fixed text-primary-container dark:bg-ai-container dark:text-on-ai-container">
              {s.pending_approval} {s.pending_approval === 1 ? 'draft' : 'drafts'}
            </Badge>
          )
        }
        caption={summary && s.pending_approval === 0 ? 'All AI suggestions reviewed' : 'AI drafts awaiting sign-off'}
        iconBox={
          s.pending_approval === 0 && summary ? (
            <IconBox name="task_alt" className="bg-surface-container text-secondary" />
          ) : (
            <IconBox name="smart_toy" className="bg-warning-container text-warning" />
          )
        }
      />
      <Card
        label="Escalated"
        value={pending(s.escalated)}
        valueClass={s.escalated ? 'text-error dark:text-critical' : 'text-on-surface'}
        badge={
          summary &&
          (s.escalated ? (
            <Badge className="bg-error-container/60 font-semibold text-error dark:text-on-critical-container">Needs action</Badge>
          ) : (
            <Badge className="bg-success-container text-on-success-container">All clear</Badge>
          ))
        }
        caption={summary && !s.escalated ? 'Zero active SLA risks' : 'Waiting on a human'}
        captionClass={s.escalated ? 'text-error/90 dark:text-critical' : 'text-secondary'}
        iconBox={
          summary && !s.escalated ? (
            <IconBox name="verified" className="bg-success-container text-success" />
          ) : (
            <IconBox name="alarm" className="bg-error-container/40 text-error dark:text-critical" />
          )
        }
      />
      <Card
        label="Resolved Today"
        value={
          summary ? (
            <>
              <span className={done ? 'text-success' : ''}>{s.resolvedToday}</span>
              <span className="font-body-md text-body-md text-secondary"> / {DAILY_TARGET} target</span>
            </>
          ) : null
        }
        caption={done ? 'Shift goal accomplished! 🎉' : 'Toward shift target'}
        captionClass={done ? 'text-on-success-container font-medium' : 'text-secondary'}
      >
        <Ring value={s.resolvedToday} done={done} />
      </Card>
    </div>
  );
}
