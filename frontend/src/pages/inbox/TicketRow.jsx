import { forwardRef } from 'react';
import Icon from '../../components/ui/Icon';
import {
  SENTIMENT_META,
  SOURCE_META,
  categoryLabel,
  displayName,
  priorityMeta,
  slaState,
  statusBadge,
  timeAgo,
} from '../../lib/tickets';

// Not answered yet = shown bold with an unread dot (the designs' "unread" rows)
const isUnread = (t) => !t.firstResponseAt && ['new', 'pending_approval'].includes(t.status);

function SlaCell({ t, now }) {
  const sla = slaState(t, now);
  const source = SOURCE_META[t.source] || SOURCE_META.email;
  if (sla.level === 'breached' || sla.level === 'risk') {
    return (
      <>
        <span className="tnum font-label-xs text-label-xs font-bold text-critical">{sla.label}</span>
        <span className="font-label-xs text-label-xs uppercase tracking-tighter text-critical/80">
          {sla.level === 'breached' ? 'SLA breached' : 'SLA breach risk'}
        </span>
      </>
    );
  }
  if (sla.level === 'watch') {
    return (
      <>
        <span className="tnum font-label-xs text-label-xs font-semibold text-on-warning-container">{sla.label}</span>
        <span className="font-label-xs text-label-xs text-secondary">{t.assignedTo ? `Assigned · ${t.assignedTo.name.split(' ')[0]}` : 'Unassigned'}</span>
      </>
    );
  }
  return (
    <>
      <span className={`tnum font-label-sm text-label-sm ${isUnread(t) ? 'font-semibold text-on-surface' : 'text-secondary'}`}>
        {timeAgo(t.createdAt, now)}
      </span>
      <span className="flex items-center gap-0.5 font-label-xs text-label-xs text-secondary">
        <Icon name={source.icon} size={13} /> {source.label}
      </span>
    </>
  );
}

/** One row of the ticket table (inbox_ticket_queue_ai_triage_1). */
const TicketRow = forwardRef(function TicketRow({ ticket: t, selected, compact, now, onOpen, onSelect }, ref) {
  const p = priorityMeta(t.priority);
  const pinned = t.priority === 'critical' || t.priority === 'high';
  const unread = isUnread(t);
  const badge = statusBadge(t);
  const sentiment = SENTIMENT_META[t.sentiment];
  const confidence = t.confidence != null ? Math.round(t.confidence * 100) : null;

  return (
    <div
      ref={ref}
      role="row"
      aria-selected={selected}
      tabIndex={-1}
      onClick={() => onOpen(t)}
      onMouseDown={() => onSelect()}
      className={`group relative flex cursor-pointer items-center px-space-md transition-colors focus:outline-none ${compact ? 'py-1.5' : 'py-3'} ${
        selected
          ? 'bg-ai-container/70 dark:bg-[#1e293b]'
          : pinned
            ? p.row
            : unread
              ? 'bg-surface-container-lowest hover:bg-surface-container-low dark:hover:bg-[#1e293b]/60'
              : 'bg-surface-container-lowest/50 hover:bg-surface-container-low dark:hover:bg-[#1e293b]/60'
      }`}
    >
      {(pinned || selected) && (
        <div className={`absolute bottom-0 left-0 top-0 ${selected ? 'w-[3px] bg-primary-container' : `w-1 ${p.bar}`}`} />
      )}

      {/* Priority */}
      <div role="cell" className="flex w-24 shrink-0 items-center gap-1.5 px-2">
        <span className="relative flex h-2 w-2">
          {t.priority === 'critical' && <span className={`absolute inline-flex h-full w-full rounded-full opacity-60 ${p.dot}`} />}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${p.dot.replace('motion-safe:animate-ping', '')}`} />
        </span>
        <span className={`font-label-xs text-label-xs uppercase ${p.text}`}>{p.code}</span>
      </div>

      {/* Customer */}
      <div role="cell" className="flex w-48 min-w-0 shrink-0 flex-col px-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {unread && !pinned && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary-container" />}
          <span className={`truncate font-label-md text-label-md ${unread ? 'font-semibold text-on-surface' : 'font-medium text-on-surface-variant'}`}>
            {displayName(t)}
          </span>
        </div>
        <span className="truncate font-label-xs text-label-xs text-secondary">{t.customerEmail}</span>
      </div>

      {/* Subject + preview */}
      <div role="cell" className="flex min-w-0 flex-1 flex-col px-3 pr-4">
        <div className="flex min-w-0 items-center gap-2">
          {pinned && <Icon name="push_pin" size={16} className={`shrink-0 ${p.pin}`} />}
          <span className="shrink-0 font-mono text-[11px] text-secondary">{t.ticketNumber}</span>
          <span
            className={`truncate ${unread || pinned ? 'font-headline-sm text-headline-sm font-semibold' : 'font-body-md text-body-md font-medium'} text-on-surface`}
          >
            {t.subject}
          </span>
        </div>
        {!compact && t.preview && <p className="mt-0.5 truncate font-body-sm text-body-sm text-secondary">{t.preview}</p>}
      </div>

      {/* AI intent + confidence */}
      <div role="cell" className="hidden w-48 min-w-0 shrink-0 flex-col gap-1 px-2 lg:flex">
        {t.category ? (
          <>
            <span className="self-start truncate rounded bg-surface-container px-2 py-0.5 font-label-xs text-label-xs font-medium text-on-surface-variant">
              {categoryLabel(t.category)}
              {t.team?.name ? ` · ${t.team.name}` : ''}
            </span>
            {confidence != null && !compact && (
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-container">
                  <div className="h-full rounded-full bg-primary-container" style={{ width: `${confidence}%` }} />
                </div>
                <span className="tnum font-mono text-[11px] text-secondary">{confidence}%</span>
              </div>
            )}
          </>
        ) : (
          <span className="font-label-xs text-label-xs italic text-secondary">Classifying…</span>
        )}
      </div>

      {/* Sentiment */}
      <div role="cell" className="hidden w-28 shrink-0 items-center gap-1.5 px-2 md:flex">
        {sentiment ? (
          <>
            <span className="text-[14px]" aria-hidden="true">{sentiment.emoji}</span>
            <span className="font-label-xs text-label-xs text-on-surface-variant">{sentiment.label}</span>
          </>
        ) : (
          <span className="font-label-xs text-label-xs text-secondary">—</span>
        )}
      </div>

      {/* Status */}
      <div role="cell" className="w-36 shrink-0 px-2">
        <span className={badge.className}>
          {badge.icon ? <Icon name={badge.icon} size={13} /> : <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />}
          {badge.label}
        </span>
      </div>

      {/* Time / SLA */}
      <div role="cell" className="flex w-32 shrink-0 flex-col items-end px-2 text-right">
        <SlaCell t={t} now={now} />
      </div>
    </div>
  );
});

export default TicketRow;
