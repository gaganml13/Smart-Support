import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import LoadError from '../../components/ui/LoadError';
import Icon from '../../components/ui/Icon';
import Menu from '../../components/ui/Menu';
import { TICKETS_CHANGED, useToast } from '../../components/ui/Toaster';
import { useAuth } from '../../auth/AuthContext';
import useHotkeys from '../../hooks/useHotkeys';
import useNow from '../../hooks/useNow';
import { ticketsApi } from '../../lib/api';
import {
  SENTIMENT_META,
  categoryLabel,
  displayName,
  formatCountdown,
  formatDateTime,
  initials,
  priorityMeta,
  slaState,
  timeAgo,
} from '../../lib/tickets';
import { setTicketList } from '../../stores/ticketNavigation';

const POLL_MS = 30_000;

const TIER_OPTIONS = [
  { value: 'all', label: 'All tiers' },
  { value: 'critical', label: 'P0 · Critical' },
  { value: 'high', label: 'P1 · High' },
  { value: 'medium', label: 'P2 · Normal' },
  { value: 'low', label: 'P3 · Low' },
];
const OWNER_OPTIONS = [
  { value: 'all', label: 'Anyone' },
  { value: 'me', label: 'Assigned to me' },
  { value: 'none', label: 'Unassigned' },
];

const isMine = (t, user) => Boolean(t.assignedTo && user && String(t.assignedTo._id) === String(user._id));

/** Risk presentation for a card, from the live SLA state. */
function riskOf(t, now) {
  const sla = slaState(t, now);
  if (sla.level === 'breached') {
    return { sla, badge: 'SLA breached', tone: 'critical', timer: `Breached ${formatCountdown(sla.ms)} ago`, urgent: true };
  }
  if (sla.level === 'risk') return { sla, badge: 'Breach risk', tone: 'critical', timer: `Breach in ${formatCountdown(sla.ms)}`, urgent: true };
  const timer = sla.ms != null ? `SLA: ${formatCountdown(sla.ms)} remaining` : 'No SLA set';
  if (t.priority === 'critical') return { sla, badge: 'Critical', tone: 'critical', timer };
  return { sla, badge: 'Needs attention', tone: 'warning', timer };
}

const BADGE = {
  critical: 'bg-error-container text-error dark:text-on-critical-container',
  warning: 'bg-warning-container text-on-warning-container',
};
const DOT = { critical: 'bg-error dark:bg-critical', warning: 'bg-warning' };

function IncidentCard({ ticket: t, now, selected, mine, onSelect, onAssign, canAssign, cardRef }) {
  const risk = riskOf(t, now);
  const p = priorityMeta(t.priority);
  const a = t.automation || {};
  const conf = t.confidence != null ? Math.round(t.confidence * 100) : null;
  const escalatedAt = a.reviewAction === 'escalated' || a.reviewAction === 'rejected' ? a.reviewedAt : a.finishedAt;
  const byAgent = a.reviewAction === 'escalated' || a.reviewAction === 'rejected';

  return (
    <article
      ref={cardRef}
      onClick={onSelect}
      aria-current={selected || undefined}
      className={`flex cursor-pointer flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-sm transition-all hover:shadow-md dark:border dark:border-line ${
        selected ? 'ring-2 ring-primary-container dark:border-transparent' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-space-sm">
        <div className="flex flex-wrap items-center gap-space-xs">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-label-xs text-label-xs font-semibold uppercase ${BADGE[risk.tone]}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${DOT[risk.tone]} ${risk.urgent ? 'motion-safe:animate-pulse' : ''}`} />
            {risk.badge}
          </span>
          <span className="rounded bg-surface-container px-2 py-0.5 font-mono text-label-xs text-secondary">{t.ticketNumber}</span>
          <span className="font-label-xs text-label-xs text-secondary">Opened {timeAgo(t.createdAt, now)}</span>
        </div>
        <div
          role="timer"
          aria-label={risk.timer}
          className={`tnum flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 ${
            risk.urgent ? 'bg-error-container/40 text-error dark:text-critical' : 'bg-surface-container-low text-on-surface-variant'
          }`}
        >
          <Icon name={risk.urgent ? 'alarm' : 'schedule'} size={16} className={risk.urgent ? '' : 'text-secondary'} />
          <span className="font-mono text-label-xs font-semibold tracking-tight">{risk.timer}</span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <h2 className={`${t.priority === 'critical' ? 'font-headline-md text-headline-md' : 'font-headline-sm text-headline-sm'} font-semibold tracking-tight text-on-surface`}>
          {t.subject}
        </h2>
        {t.preview && <p className="line-clamp-2 font-body-sm text-body-sm text-on-surface-variant">{t.preview}</p>}
      </div>

      <div className="grid grid-cols-3 gap-space-xs rounded-lg bg-surface-container-low p-space-sm">
        <div className="flex min-w-0 flex-col px-space-xs">
          <span className="font-label-xs text-label-xs text-secondary">Priority · Category</span>
          <span className="truncate font-label-md text-label-md font-semibold text-on-surface">
            {p.code.replace(' · ', ' ')} · {categoryLabel(t.category)}
          </span>
        </div>
        <div className="flex min-w-0 flex-col px-space-xs">
          <span className="font-label-xs text-label-xs text-secondary">Customer</span>
          <span className="truncate font-label-md text-label-md font-semibold text-on-surface" title={t.customerEmail}>
            {displayName(t)}
          </span>
        </div>
        <div className="flex min-w-0 flex-col px-space-xs">
          <span className="font-label-xs text-label-xs text-secondary">Escalated by</span>
          <span className="truncate font-label-md text-label-md font-semibold text-on-surface">
            {byAgent ? 'Agent' : 'AI triage'}
            {escalatedAt ? ` · ${timeAgo(escalatedAt, now)}` : ''}
            {!byAgent && conf != null ? ` · ${conf}%` : ''}
          </span>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-space-md pt-space-xs sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-space-sm">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-label-xs text-label-xs font-semibold ${
              t.assignedTo ? 'bg-primary-fixed text-on-primary-fixed-variant dark:bg-ai-container dark:text-on-ai-container' : 'border border-dashed border-outline-variant text-secondary'
            }`}
          >
            {t.assignedTo ? initials(t.assignedTo.name) : <Icon name="person" size={16} />}
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="font-label-xs text-label-xs text-secondary">{t.assignedTo ? 'Assigned lead' : 'Assignee'}</span>
            <span className="truncate font-label-sm text-label-sm font-medium text-on-surface">
              {t.assignedTo ? (mine ? `${t.assignedTo.name} (you)` : t.assignedTo.name) : 'Unassigned'}{t.team?.name ? ` · ${t.team.name}` : ''}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-space-sm" onClick={(e) => e.stopPropagation()}>
          <Link to={`/tickets/${t._id}`} className="btn h-9 bg-surface-container-low text-on-surface hover:bg-surface-container">
            <Icon name="open_in_new" size={18} className="text-secondary" />
            Open ticket
          </Link>
          {!canAssign ? null : mine ? (
            <button type="button" onClick={onAssign} className="btn h-9 bg-surface-container-low text-secondary hover:bg-surface-container hover:text-on-surface">
              <Icon name="person_remove" size={18} />
              Unassign
            </button>
          ) : (
            <button type="button" onClick={onAssign} className="btn-primary h-9">
              <Icon name="person_add" size={18} />
              {t.assignedTo ? 'Take over' : 'Assign to me'}
              <span className="rounded bg-surface-container-lowest/20 px-1.5 py-0.5 font-mono text-[11px]">M</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/** Timeline for the selected ticket, built from its history (Incident Event Stream). */
function buildEvents(t) {
  if (!t) return [];
  const events = [];
  const a = t.automation || {};
  const conversation = t.conversation?.length ? t.conversation : [{ from: 'customer', body: t.body, sentAt: t.createdAt }];
  conversation.forEach((m, i) => {
    if (m.from === 'system') {
      events.push({ at: m.sentAt, dot: 'bg-warning', title: m.body, text: '' });
      return;
    }
    const fromUs = m.from === 'agent' || m.from === 'ai';
    events.push({
      at: m.sentAt,
      dot: fromUs ? 'bg-primary-container' : 'bg-secondary',
      title: i === 0 ? 'Customer wrote in' : fromUs ? (m.from === 'ai' ? 'AI auto-reply sent' : 'Agent replied') : 'Customer replied',
      text: String(m.body || '').slice(0, 140),
    });
  });
  if (a.finishedAt) {
    events.push({
      at: a.finishedAt,
      dot: a.route === 'escalate' ? 'bg-error dark:bg-critical' : 'bg-primary-container',
      title: a.route === 'escalate' ? 'AI triage escalated' : a.route === 'review' ? 'AI drafted a reply for review' : 'AI triage completed',
      text: a.reason,
    });
  }
  if (a.reviewedAt && a.reviewAction) {
    const label = { escalated: 'Escalated by agent', rejected: 'AI draft rejected · escalated', approved: 'AI draft approved', edited: 'Edited draft sent', manual_reply: 'Agent replied' };
    events.push({ at: a.reviewedAt, dot: 'bg-warning', title: label[a.reviewAction] || a.reviewAction, text: a.reviewAction === 'escalated' || a.reviewAction === 'rejected' ? a.reason : '' });
  }
  if (t.slaDueAt) {
    const breached = new Date(t.slaDueAt).getTime() < Date.now();
    events.push({ at: t.slaDueAt, dot: breached ? 'bg-error dark:bg-critical' : 'bg-outline-variant', title: breached ? 'SLA breached' : 'SLA due', text: '', future: !breached });
  }
  return events.sort((x, y) => new Date(x.at) - new Date(y.at));
}

function AnalysisPanel({ ticket: t, detail, failed, onRetry, now }) {
  const [copied, setCopied] = useState(false);
  if (!t) return null;
  const a = t.automation || {};
  const conf = t.confidence != null ? Math.round(t.confidence * 100) : null;
  const sentiment = SENTIMENT_META[t.sentiment];
  const events = buildEvents(detail);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tickets/${t._id}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked: nothing to do
    }
  };

  return (
    <div className="flex flex-col gap-space-lg">
      <section className="card flex flex-col gap-space-md p-space-lg" aria-label="Escalation analysis">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline-md text-headline-md text-on-surface">Escalation Analysis</h2>
          <span className="rounded-full bg-ai-container px-2 py-0.5 font-mono text-label-xs font-semibold text-on-ai-container">AI TRIAGE</span>
        </div>
        <div className="flex flex-col gap-space-sm rounded-xl bg-surface-container-low p-space-md">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-label-sm text-label-sm font-semibold uppercase tracking-wide text-on-surface-variant">
              Target: {t.ticketNumber}
            </span>
            {conf != null && (
              <span className="shrink-0 rounded-full bg-success-container px-2 py-0.5 font-label-xs text-label-xs font-semibold text-on-success-container">
                Confidence {conf}%
              </span>
            )}
          </div>
          <p className="font-body-md text-body-md text-on-surface">{a.reason || 'Escalated for human handling.'}</p>
          {t.keywordsHighlighted?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 rounded-lg bg-surface-container-lowest p-space-sm dark:bg-surface">
              <span className="w-full font-label-xs text-label-xs text-secondary">Signals the model picked up</span>
              {t.keywordsHighlighted.map((k) => (
                <span key={k} className="rounded bg-error-container/60 px-1.5 py-0.5 font-mono text-label-xs font-semibold text-on-error-container">
                  {k}
                </span>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between pt-1">
            <button type="button" onClick={copy} className="inline-flex items-center gap-1 font-label-sm text-label-sm text-primary hover:underline">
              <Icon name={copied ? 'check' : 'content_copy'} size={16} />
              {copied ? 'Link copied' : 'Copy ticket link'}
            </button>
            <span className="font-label-xs text-label-xs text-secondary">Updated {timeAgo(t.updatedAt, now)}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-space-sm">
          <div className="flex flex-col rounded-lg bg-surface-container-low p-2.5">
            <span className="font-label-xs text-label-xs text-secondary">Sentiment</span>
            <span className="font-label-md text-label-md font-semibold text-on-surface">{sentiment ? `${sentiment.emoji} ${sentiment.label}` : '—'}</span>
          </div>
          <div className="flex flex-col rounded-lg bg-surface-container-low p-2.5">
            <span className="font-label-xs text-label-xs text-secondary">AI reply draft</span>
            <span className="font-label-md text-label-md font-semibold text-on-surface">{t.replyDraft ? 'Ready in ticket' : 'None'}</span>
          </div>
        </div>
        <Link to={`/tickets/${t._id}`} className="btn-primary self-start">
          Open ticket to respond
          <Icon name="arrow_forward" size={18} />
        </Link>
      </section>

      <section className="card flex flex-col gap-space-md p-space-lg" aria-label="Event stream">
        <div className="flex items-center justify-between">
          <h2 className="font-headline-md text-headline-md text-on-surface">Ticket Event Stream</h2>
          <span className="flex items-center gap-1.5 font-label-sm text-label-sm text-on-success-container">
            <span className="h-2 w-2 rounded-full bg-success motion-safe:animate-pulse" /> Live
          </span>
        </div>
        {!detail && failed ? (
          <LoadError message="Couldn’t load this ticket’s history." onRetry={onRetry} />
        ) : !detail ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-surface-container" />
            ))}
          </div>
        ) : (
          <ol className="relative flex flex-col gap-space-md border-l border-line pl-space-lg">
            {events.map((e, i) => (
              <li key={i} className={`relative ${e.future ? 'opacity-60' : ''}`}>
                <span className={`absolute -left-[calc(1rem+5px)] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-surface-container-lowest ${e.dot}`} />
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-label-md text-label-md font-semibold text-on-surface">{e.title}</span>
                  <span className="tnum shrink-0 font-mono text-label-xs text-secondary">{formatDateTime(e.at)}</span>
                </div>
                {e.text && <p className="mt-0.5 line-clamp-2 font-body-sm text-body-sm text-on-surface-variant">{e.text}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export default function EscalatedPage() {
  const toast = useToast();
  const { user, can } = useAuth();
  const navigate = useNavigate();
  const now = useNow(1000); // live countdowns
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [tier, setTier] = useState('all');
  const [owner, setOwner] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [details, setDetails] = useState({});
  const [detailFailed, setDetailFailed] = useState(null); // id of the ticket that didn't load
  const [attempt, setAttempt] = useState(0);
  const cardRefs = useRef({});

  const load = useCallback(async () => {
    try {
      const res = await ticketsApi.list({ status: 'escalated', sort: 'sla', limit: 100 });
      setItems(res.items);
      setStatus('ready');
      setError(null);
    } catch (err) {
      setError(err);
      setStatus((s) => (s === 'ready' ? 'ready' : 'error'));
    }
  }, []);

  useEffect(() => {
    load();
    const refresh = () => document.visibilityState === 'visible' && load();
    const timer = setInterval(refresh, POLL_MS);
    window.addEventListener(TICKETS_CHANGED, refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener(TICKETS_CHANGED, refresh);
    };
  }, [load]);

  // Most urgent first: breached (longest overdue first), then soonest due; no SLA last
  const sorted = useMemo(() => {
    const due = (t) => (t.slaDueAt ? new Date(t.slaDueAt).getTime() : Infinity);
    return items
      .filter((t) => !toast.pendingIds.has(t._id))
      .filter((t) => tier === 'all' || t.priority === tier)
      .filter((t) => owner === 'all' || (owner === 'me' ? isMine(t, user) : !t.assignedTo))
      .sort((x, y) => due(x) - due(y));
  }, [items, toast.pendingIds, tier, owner, user]);

  const selected = sorted.find((t) => t._id === selectedId) || sorted[0] || null;
  const selectedIndex = selected ? sorted.indexOf(selected) : -1;

  useEffect(() => {
    setTicketList(sorted.map((t) => t._id), '/escalated', 'Escalated');
  }, [sorted]);

  useEffect(() => {
    if (!selected?._id) return;
    let cancelled = false;
    setDetailFailed(null);
    ticketsApi
      .get(selected._id)
      .then((full) => !cancelled && setDetails((d) => ({ ...d, [full._id]: full })))
      .catch(() => !cancelled && setDetailFailed(selected._id));
    return () => {
      cancelled = true;
    };
  }, [selected?._id, selected?.updatedAt, attempt]);

  const select = (i) => {
    const t = sorted[Math.max(0, Math.min(sorted.length - 1, i))];
    if (!t) return;
    setSelectedId(t._id);
    cardRefs.current[t._id]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const assign = (t) => {
    const mine = isMine(t, user);
    const previous = t.assignedTo || null;
    const next = mine ? null : { _id: user._id, name: user.name, email: user.email, role: user.role };
    const patch = (assignedTo) => setItems((list) => list.map((x) => (x._id === t._id ? { ...x, assignedTo } : x)));
    patch(next);
    toast.runWithUndo({
      message: next ? `${t.ticketNumber} assigned to you` : `You’re off ${t.ticketNumber}`,
      tone: 'sent',
      commit: (o) => ticketsApi.update(t._id, { assignedTo: next ? next._id : null }, o),
      onCommit: (res) => res && patch(res.assignedTo || null),
      onUndo: () => patch(previous),
      onError: () => patch(previous),
    });
  };

  useHotkeys({
    j: () => select(selectedIndex + 1),
    k: () => select(selectedIndex - 1),
    ArrowDown: () => select(selectedIndex + 1),
    ArrowUp: () => select(selectedIndex - 1),
    Enter: () => selected && navigate(`/tickets/${selected._id}`),
    m: () => selected && can('tickets.reply', 'tickets.assign') && assign(selected),
  });

  // Header risk summary and SLA window bar
  const levels = sorted.map((t) => slaState(t, now).level);
  const breached = levels.filter((l) => l === 'breached').length;
  const atRisk = levels.filter((l) => l === 'risk').length;
  const onTrack = sorted.length - breached - atRisk;
  const soonest = sorted.find((t) => slaState(t, now).level === 'risk');
  const pct = (n) => (sorted.length ? (n / sorted.length) * 100 : 0);
  const withinSla = sorted.length ? Math.round(((sorted.length - breached) / sorted.length) * 100) : 100;

  return (
    <div className="flex w-full flex-col gap-space-lg p-space-lg lg:p-space-xl">
      <div className="flex flex-col justify-between gap-space-md md:flex-row md:items-end">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="font-label-xs text-label-xs uppercase tracking-wider text-secondary">Triage &amp; Risk Mitigation</span>
            <span className="h-1 w-1 rounded-full bg-secondary" />
            <span className="font-mono text-label-xs text-secondary">ESCALATED QUEUE</span>
          </div>
          <div className="flex items-center gap-space-sm">
            <h1 className="font-headline-lg text-headline-lg text-on-surface">Escalated Incidents</h1>
            <span className="inline-flex items-center justify-center rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm font-semibold text-on-surface">
              {sorted.length}
            </span>
          </div>
        </div>
        <div className="card flex items-center gap-space-sm px-space-md py-2">
          <div className="flex items-center gap-2 pr-space-md">
            <span className="relative flex h-2.5 w-2.5">
              {breached + atRisk > 0 && <span className="absolute inline-flex h-full w-full rounded-full bg-error opacity-75 motion-safe:animate-ping dark:bg-critical" />}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${breached + atRisk ? 'bg-error dark:bg-critical' : 'bg-success'}`} />
            </span>
            <div className="flex flex-col">
              <span className="font-label-xs text-label-xs text-secondary">Breached / imminent</span>
              <span className={`tnum font-label-md text-label-md font-semibold ${breached + atRisk ? 'text-error dark:text-critical' : 'text-on-surface'}`}>
                {breached} breached · {atRisk} at risk
                {soonest ? ` (${formatCountdown(slaState(soonest, now).ms)})` : ''}
              </span>
            </div>
          </div>
          <div className="h-6 w-px bg-surface-variant" />
          <div className="flex items-center gap-2 pl-space-xs">
            <span className="h-2 w-2 rounded-full bg-warning" />
            <div className="flex flex-col">
              <span className="font-label-xs text-label-xs text-secondary">Active monitoring</span>
              <span className="font-label-md text-label-md font-medium text-on-surface">{onTrack} within SLA</span>
            </div>
          </div>
        </div>
      </div>

      <div className="card flex flex-col items-stretch justify-between gap-space-md p-space-md md:flex-row md:items-center">
        <div className="flex flex-1 items-center gap-space-md">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container text-primary">
            <Icon name="timer" size={22} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="font-label-sm text-label-sm font-medium text-on-surface">SLA compliance window</span>
              <span className="tnum font-mono text-label-xs text-secondary">{withinSla}% not yet breached</span>
            </div>
            <div
              className="flex h-2 w-full overflow-hidden rounded-full bg-surface-container"
              role="img"
              aria-label={`${breached} breached, ${atRisk} due within an hour, ${onTrack} on track`}
            >
              <div className="h-full bg-error transition-all duration-500 dark:bg-critical" style={{ width: `${pct(breached)}%` }} />
              <div className="h-full bg-amber-400 transition-all duration-500" style={{ width: `${pct(atRisk)}%` }} />
              <div className="h-full bg-primary transition-all duration-500 dark:bg-primary-container" style={{ width: `${pct(onTrack)}%` }} />
            </div>
            <div className="mt-1.5 flex gap-space-md font-label-xs text-label-xs text-secondary">
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-error dark:bg-critical" />{breached} breached</span>
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-400" />{atRisk} due &lt; 1h</span>
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-primary dark:bg-primary-container" />{onTrack} on track</span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-space-sm self-end md:self-center">
          <Menu icon="tune" value={tier} options={TIER_OPTIONS} onChange={setTier} align="right" />
          <Menu icon="person" value={owner} options={OWNER_OPTIONS} onChange={setOwner} align="right" />
        </div>
      </div>

      {status === 'loading' ? (
        <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-12" aria-busy="true">
          <div className="flex flex-col gap-space-md xl:col-span-7">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card h-56 animate-pulse" />
            ))}
          </div>
          <div className="card h-96 animate-pulse xl:col-span-5" />
        </div>
      ) : status === 'error' ? (
        <div className="card flex flex-col items-center gap-space-md py-16 text-center" role="alert">
          <Icon name="cloud_off" size={28} className="text-critical" />
          <p className="font-body-md text-body-md text-on-surface">Couldn’t load escalations: {error?.message}</p>
          <button type="button" className="btn-secondary" onClick={load}>
            Try again
          </button>
        </div>
      ) : !sorted.length ? (
        <div className="card flex flex-col items-center gap-space-md px-space-lg py-20 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-container text-success">
            <Icon name="verified" size={30} />
          </div>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">{items.length ? 'Nothing matches these filters' : 'No escalations. All clear.'}</h2>
          <p className="max-w-md font-body-md text-body-md text-secondary">
            {items.length ? 'Try another tier or owner filter.' : 'Critical and low-confidence tickets land here, ordered by SLA risk.'}
          </p>
          {items.length > 0 && (
            <button type="button" className="btn-secondary" onClick={() => (setTier('all'), setOwner('all'))}>
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-space-lg xl:grid-cols-12">
          <div className="flex flex-col gap-space-md xl:col-span-7" aria-label="Escalated tickets by SLA risk">
            {sorted.map((t) => (
              <IncidentCard
                key={t._id}
                cardRef={(el) => (cardRefs.current[t._id] = el)}
                ticket={t}
                now={now}
                selected={t._id === selected?._id}
                mine={isMine(t, user)}
                onSelect={() => setSelectedId(t._id)}
                onAssign={() => assign(t)}
                canAssign={can('tickets.reply', 'tickets.assign')}
              />
            ))}
            <p className="px-1 font-label-xs text-label-xs text-secondary">
              <kbd className="kbd">J</kbd> <kbd className="kbd">K</kbd> select · <kbd className="kbd">↵</kbd> open · <kbd className="kbd">M</kbd> assign to me
            </p>
          </div>
          <div className="xl:sticky xl:top-20 xl:col-span-5 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
            <AnalysisPanel
              ticket={selected}
              detail={selected ? details[selected._id] : null}
              failed={selected?._id === detailFailed}
              onRetry={() => setAttempt((n) => n + 1)}
              now={now}
            />
          </div>
        </div>
      )}
    </div>
  );
}
