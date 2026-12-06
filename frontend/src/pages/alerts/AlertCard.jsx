import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadError from '../../components/ui/LoadError';
import Icon from '../../components/ui/Icon';
import Sparkline from '../../components/charts/Sparkline';
import { CLOSED_STATUSES, displayName, formatDateTime, statusBadge, timeAgo } from '../../lib/tickets';
import { setTicketList } from '../../stores/ticketNavigation';
import { DEFAULT_BULK_REPLY, alertRef, severityMeta, velocity } from './alertMeta';

const SAMPLE = 3;

function Fact({ label, children, tone }) {
  return (
    <div className="min-w-0">
      <p className="font-label-sm text-label-sm text-secondary">{label}</p>
      <p className={`truncate font-body-sm text-body-sm font-medium ${tone || 'text-on-surface'}`}>{children}</p>
    </div>
  );
}

function VelocityBox({ alert, detail, timeline, failed, now }) {
  const sev = severityMeta(alert.severity);
  const v = velocity(detail?.tickets, now);
  const points = (timeline?.buckets || []).map((b) => ({
    label: new Date(b.hour).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    value: b.count,
  }));
  let headline = `${v.current} tkt/h`;
  if (v.change != null) headline = `${v.change >= 0 ? '+' : ''}${Math.round(v.change * 100)}%`;
  else if (v.current) headline = `+${v.current} new`;

  return (
    <div className="flex shrink-0 items-center gap-space-md rounded-xl border border-line px-space-md py-space-sm">
      <div className="text-right">
        <p className="font-label-sm text-label-sm text-secondary">Velocity (1h)</p>
        <p className="tnum font-headline-sm text-headline-sm" style={{ color: sev.color }}>
          {headline}
        </p>
        <p className="tnum font-label-sm text-label-sm text-muted">
          {v.current} vs {v.previous} prev hr
        </p>
      </div>
      {failed && !points.length ? (
        <span className="w-32 text-center font-label-sm text-label-sm text-muted">Trend unavailable</span>
      ) : points.length ? (
        <Sparkline points={points} color={sev.color} width={128} height={40} unit=" tickets" ariaLabel={`Tickets per hour, last 24 hours, for ${alert.title}`} />
      ) : (
        <div className="h-10 w-32 animate-pulse rounded bg-surface-container-high" />
      )}
    </div>
  );
}

function TicketLine({ ticket, onOpen, now }) {
  const badge = statusBadge(ticket);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-space-md rounded-lg bg-surface-container-low px-space-md py-space-sm text-left transition-colors hover:bg-surface-container-high"
      >
        <Icon name={ticket.source === 'feedback' ? 'forum' : 'mail'} size={18} className="mt-0.5 text-secondary" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-space-sm gap-y-1">
            <span className="font-mono text-label-sm font-semibold text-primary">#{ticket.ticketNumber}</span>
            <span className="font-label-sm text-label-sm text-secondary">· {displayName(ticket)}</span>
            <span className={badge.className}>
              {badge.dot && <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />}
              {badge.label}
            </span>
          </div>
          <p className="truncate font-body-sm text-body-sm text-on-surface">“{ticket.subject}”</p>
        </div>
        <span className="shrink-0 font-label-sm text-label-sm text-muted">{timeAgo(ticket.createdAt, now)}</span>
      </button>
    </li>
  );
}

function BulkComposer({ alert, openCount, onSend, onCancel }) {
  const [body, setBody] = useState(() => DEFAULT_BULK_REPLY(alert.clusterKeyword));
  const [resolve, setResolve] = useState(false);
  const id = useId();
  const valid = body.trim().length > 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSend(body.trim(), resolve);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && valid) {
          e.preventDefault();
          onSend(body.trim(), resolve);
        }
      }}
      className="flex flex-col gap-space-sm rounded-xl border border-ai-line bg-ai-container/50 p-space-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <label htmlFor={id} className="flex items-center gap-1.5 font-label-md text-label-md font-semibold text-on-ai-container">
          <Icon name="forward_to_inbox" size={18} />
          Bulk reply to {openCount} open {openCount === 1 ? 'ticket' : 'tickets'}
        </label>
        <span className="font-label-sm text-label-sm text-secondary">
          <code className="kbd">{'{{name}}'}</code> becomes each customer’s first name
        </span>
      </div>
      <textarea
        id={id}
        autoFocus
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={8}
        className="input h-auto resize-y py-space-sm font-body-md text-body-md leading-relaxed"
      />
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <label className="flex cursor-pointer items-center gap-space-sm font-body-sm text-body-sm text-on-surface">
          <input
            type="checkbox"
            checked={resolve}
            onChange={(e) => setResolve(e.target.checked)}
            className="h-4 w-4 rounded border-line accent-primary-container"
          />
          Mark these tickets resolved after sending
        </label>
        <div className="flex items-center gap-space-sm">
          <button type="button" onClick={onCancel} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={!valid || !openCount} className="btn-primary">
            <Icon name="send" size={18} />
            Send to {openCount}
            <span className="kbd hidden border-white/30 bg-white/15 text-white sm:inline">Ctrl ↵</span>
          </button>
        </div>
      </div>
    </form>
  );
}

export default function AlertCard({ alert, detail, timeline, failed, onRetry, canManage, now, onStatus, onBulkReply }) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [composing, setComposing] = useState(false);
  const sev = severityMeta(alert.severity);
  const tickets = detail?.tickets || [];
  const shown = expanded ? tickets : tickets.slice(0, SAMPLE);
  const openTickets = tickets.filter((t) => !CLOSED_STATUSES.includes(t.status));
  const incident = alert.status === 'incident';

  const openTicket = (t) => {
    setTicketList(
      tickets.map((x) => x._id),
      '/alerts',
      'Alerts'
    );
    navigate(`/tickets/${t._id}`);
  };

  return (
    <article
      aria-label={alert.title}
      className={`card flex flex-col gap-space-md border-l-4 p-space-lg dark:border-l-4 ${sev.border}`}
    >
      <header className="flex flex-col gap-space-md lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-space-sm">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label-xs text-label-xs uppercase ${sev.badge}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${sev.dot} ${alert.severity === 'critical' ? 'motion-safe:animate-pulse' : ''}`} />
              {sev.label}
            </span>
            <span className="font-mono text-label-sm text-secondary">{alertRef(alert)}</span>
            <span className="rounded bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
              Cluster: {alert.clusterKeyword}
            </span>
            {incident && (
              <span className="inline-flex items-center gap-1 rounded-full bg-critical px-2.5 py-0.5 font-label-xs text-label-xs uppercase text-white dark:text-on-error">
                <Icon name="emergency" size={14} />
                Incident open
              </span>
            )}
          </div>
          <h3 className="mt-space-sm font-headline-md text-headline-md text-on-surface">{alert.title}</h3>
        </div>
        <VelocityBox alert={alert} detail={detail} timeline={timeline} failed={failed} now={now} />
      </header>

      <div className="grid grid-cols-2 gap-space-md rounded-xl bg-surface-container-low px-space-md py-space-sm md:grid-cols-4">
        <Fact label="Tickets in cluster">
          {alert.count} {alert.count === 1 ? 'ticket' : 'tickets'}
          {detail && openTickets.length !== tickets.length ? ` · ${openTickets.length} open` : ''}
        </Fact>
        <Fact label="First detected">
          {formatDateTime(alert.firstSeenAt)} ({timeAgo(alert.firstSeenAt, now)})
        </Fact>
        <Fact label="Latest detection window" tone={alert.lastWindowCount >= 10 ? 'text-critical' : undefined}>
          {alert.lastWindowCount} in the hour to {new Date(alert.lastSeenAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
        </Fact>
        <Fact label="Suggested next step" tone="text-primary">
          {incident ? 'Bulk reply, then resolve' : alert.severity === 'critical' ? 'Escalate to incident' : 'Acknowledge with bulk reply'}
        </Fact>
      </div>

      {alert.keywords?.length > 0 && (
        <div className="flex flex-wrap items-center gap-space-xs">
          <span className="mr-1 font-label-sm text-label-sm text-secondary">Common keywords:</span>
          {alert.keywords.map((k) => (
            <span key={k} className="rounded-full border border-line px-2.5 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
              {k}
            </span>
          ))}
        </div>
      )}

      <section>
        <div className="mb-space-sm flex items-center justify-between">
          <h4 className="font-label-xs text-label-xs uppercase tracking-wider text-secondary">
            {expanded ? 'All clustered tickets' : 'Representative clustered tickets'} ({Math.min(shown.length, tickets.length)} of {detail ? tickets.length : alert.count})
          </h4>
          <span className="font-label-sm text-label-sm text-muted">newest first</span>
        </div>
        {detail ? (
          <ul className={`flex flex-col gap-space-xs ${expanded ? 'max-h-96 overflow-y-auto pr-1' : ''}`}>
            {shown.map((t) => (
              <TicketLine key={t._id} ticket={t} now={now} onOpen={() => openTicket(t)} />
            ))}
          </ul>
        ) : failed ? (
          <LoadError message="Couldn’t load the tickets in this cluster." onRetry={onRetry} />
        ) : (
          <div className="flex flex-col gap-space-xs">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-surface-container-low" />
            ))}
          </div>
        )}
      </section>

      {composing && (
        <BulkComposer
          alert={alert}
          openCount={openTickets.length}
          onCancel={() => setComposing(false)}
          onSend={(body, resolve) => {
            setComposing(false);
            onBulkReply(alert, body, resolve, openTickets.length);
          }}
        />
      )}

      <footer className="flex flex-wrap items-center gap-space-sm border-t border-line pt-space-md">
        {canManage && !incident && (
          <button type="button" onClick={() => onStatus(alert, 'incident')} className="btn bg-critical text-white shadow-sm hover:bg-on-critical-container dark:text-on-error dark:hover:bg-on-critical-container">
            <Icon name="emergency" size={18} />
            Escalate to incident
          </button>
        )}
        {canManage && (
          <button
            type="button"
            onClick={() => setComposing((c) => !c)}
            disabled={!detail || !openTickets.length}
            title={detail && !openTickets.length ? 'Every ticket in this cluster is already closed' : undefined}
            className={incident ? 'btn-primary' : 'btn-secondary'}
            aria-expanded={composing}
          >
            <Icon name="forward_to_inbox" size={18} />
            Send bulk reply ({openTickets.length})
          </button>
        )}
        {tickets.length > SAMPLE && (
          <button type="button" onClick={() => setExpanded((e) => !e)} className="btn-secondary" aria-expanded={expanded}>
            <Icon name={expanded ? 'unfold_less' : 'list'} size={18} />
            {expanded ? 'Show fewer' : `View all ${tickets.length} tickets`}
          </button>
        )}
        {canManage && (
          <div className="ml-auto flex items-center gap-space-xs">
            {incident && (
              <button type="button" onClick={() => onStatus(alert, 'active')} className="btn-ghost h-8 px-space-md">
                Downgrade
              </button>
            )}
            <button type="button" onClick={() => onStatus(alert, 'resolved')} className="btn-ghost h-8 px-space-md">
              <Icon name="check_circle" size={16} />
              Resolve
            </button>
            <button type="button" onClick={() => onStatus(alert, 'dismissed')} className="btn-ghost h-8 px-space-md">
              Dismiss as false positive
            </button>
          </div>
        )}
      </footer>
    </article>
  );
}
