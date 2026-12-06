import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import LoadError from '../../components/ui/LoadError';
import Icon from '../../components/ui/Icon';
import { TICKETS_CHANGED, useToast } from '../../components/ui/Toaster';
import useHotkeys from '../../hooks/useHotkeys';
import useNow from '../../hooks/useNow';
import { ticketsApi } from '../../lib/api';
import {
  CATEGORY_ICONS,
  SENTIMENT_META,
  SOURCE_META,
  categoryLabel,
  displayName,
  formatCountdown,
  initials,
  priorityMeta,
  slaState,
  timeAgo,
} from '../../lib/tickets';
import { setTicketList } from '../../stores/ticketNavigation';
import { clearSavedDraft, initialText, saveDraft } from '../ticket/Composer';
import { highlight } from '../ticket/Thread';
import AllCaughtUp from './AllCaughtUp';
import useReviewSession from './useReviewSession';

const POLL_MS = 30_000;
const shortName = (t) => {
  const [first, last] = displayName(t).split(/\s+/);
  return last ? `${first} ${last[0]}.` : first;
};
const wordCount = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);

function confidenceTone(c) {
  if (c == null) return { pill: 'bg-surface-container-high text-on-surface-variant', dot: 'bg-secondary', label: 'Not scored' };
  if (c >= 0.85) return { pill: 'bg-success-container text-on-success-container', dot: 'bg-success', label: 'High confidence' };
  if (c >= 0.6) return { pill: 'bg-warning-container text-on-warning-container', dot: 'bg-warning', label: 'Medium confidence' };
  return { pill: 'bg-critical-container text-on-critical-container', dot: 'bg-critical', label: 'Low confidence' };
}

const Kbd = ({ children, className = 'bg-surface-container-high text-on-surface' }) => (
  <kbd className={`rounded px-1.5 py-0.5 font-mono text-label-xs font-bold ${className}`}>{children}</kbd>
);

/** "X of Y reviewed" widget (review_flow "Review velocity"). */
function Progress({ reviewed, remaining, avgMs }) {
  const total = reviewed + remaining;
  const pct = total ? Math.round((reviewed / total) * 100) : 100;
  const backlogMin = Math.ceil((remaining * (avgMs || 30_000)) / 60_000);
  return (
    <div className="card flex min-w-[300px] flex-col gap-2 p-space-md" role="group" aria-label="Review progress">
      <div className="flex items-center justify-between gap-space-md">
        <span className="font-label-sm text-label-sm text-secondary">Review progress</span>
        <div className="tnum flex items-center gap-1 font-label-sm text-label-sm">
          <span className={`font-semibold ${remaining ? 'text-primary' : 'text-on-success-container'}`}>
            {reviewed} of {total}
          </span>
          <span className="text-secondary">reviewed ({pct}%)</span>
        </div>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={reviewed}
        aria-label={`${reviewed} of ${total} reviewed`}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${remaining ? 'bg-gradient-to-r from-primary-container via-primary to-emerald-500 dark:via-[#818cf8]' : 'bg-emerald-500'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-secondary">
        <span className="flex items-center gap-1 font-label-xs text-label-xs">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {remaining ? `Est. backlog: ${backlogMin}m` : 'Queue status: all caught up'}
        </span>
        <span className="tnum font-mono text-label-xs">{remaining} to go</span>
      </div>
    </div>
  );
}

function FocusCard({ ticket: t, detail, failed, onRetry, text, setText, editorRef, now, onApprove }) {
  const p = priorityMeta(t.priority);
  const sla = slaState(t, now);
  const conf = confidenceTone(t.confidence);
  const pct = t.confidence != null ? Math.round(t.confidence * 100) : null;
  const sentiment = SENTIMENT_META[t.sentiment];
  const source = SOURCE_META[t.source] || SOURCE_META.email;
  const a = t.automation || {};
  const draft = (t.replyDraft || '').trim();
  const edited = text.trim() !== draft;
  const words = wordCount(text);
  const body = detail?.body ?? t.preview;
  const moreMessages = Math.max(0, (detail?.conversation?.length || 1) - 1);
  const risk =
    sla.level === 'breached'
      ? { text: 'SLA breached', className: 'text-error dark:text-critical' }
      : sla.level === 'risk'
        ? { text: 'SLA breach risk', className: 'text-error dark:text-critical' }
        : ['critical', 'high'].includes(t.priority)
          ? { text: `${p.long} priority`, className: 'text-on-warning-container' }
          : null;

  return (
    <article className="relative flex flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-md dark:border dark:border-line dark:shadow-none" aria-label={`Draft for ${t.ticketNumber}`}>
      {/* Metadata header */}
      <div className="flex flex-wrap items-center justify-between gap-space-md bg-surface-container-low px-space-lg py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-space-md">
          <div className="flex items-center gap-2">
            <span className="rounded bg-surface-container-highest px-2 py-0.5 font-mono text-label-xs font-bold text-secondary">#{t.ticketNumber}</span>
            {risk && <span className={`font-label-sm text-label-sm font-semibold ${risk.className}`}>{risk.text}</span>}
          </div>
          <div className="h-4 w-px bg-surface-container-highest" />
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-fixed font-label-xs text-label-xs font-bold text-on-primary-fixed dark:bg-ai-container dark:text-on-ai-container">
              {initials(displayName(t))}
            </div>
            <span className="truncate font-label-sm text-label-sm font-medium text-on-surface">{displayName(t)}</span>
            <span className="hidden truncate font-label-xs text-label-xs text-secondary md:inline">· {t.customerEmail}</span>
          </div>
          <div className="h-4 w-px bg-surface-container-highest" />
          <span className="inline-flex items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5 font-label-xs text-label-xs font-medium text-on-secondary-container">
            <Icon name={CATEGORY_ICONS[t.category] || 'label'} size={14} />
            {categoryLabel(t.category)}
          </span>
        </div>
        <div className="flex items-center gap-space-md">
          <div className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 shadow-sm ${conf.pill}`} title={`${conf.label}: ${a.reason || 'AI routed this draft for review'}`}>
            <span className="relative flex h-2 w-2">
              <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 motion-safe:animate-ping ${conf.dot}`} />
              <span className={`relative inline-flex h-2 w-2 rounded-full ${conf.dot}`} />
            </span>
            <span className="font-label-xs text-label-xs font-bold">{pct != null ? `${pct}% Confidence` : 'Unscored'}</span>
          </div>
          {sentiment && (
            <span className="inline-flex items-center gap-1 rounded bg-surface-container-high px-2 py-0.5 font-label-xs text-label-xs font-medium text-on-surface-variant">
              <span aria-hidden="true">{sentiment.emoji}</span> {sentiment.label}
            </span>
          )}
          <span className="flex items-center gap-1 font-label-xs text-label-xs text-secondary">
            <Icon name="schedule" size={14} /> {timeAgo(t.createdAt, now)}
          </span>
        </div>
      </div>

      {/* Two-column comparison: customer vs draft */}
      <div className="grid grid-cols-1 divide-y divide-surface-container-high lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-line">
        <div className="flex flex-col gap-space-md p-space-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-label-xs text-label-xs font-semibold uppercase tracking-wider text-secondary">Incoming customer inquiry</span>
              <span className="inline-flex items-center gap-1 rounded bg-surface-container px-1.5 py-0.5 font-label-xs text-label-xs text-secondary">
                <Icon name={source.icon} size={12} /> via {source.label}
              </span>
            </div>
          </div>
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface">{t.subject}</h2>
            <div className="mt-space-sm max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-surface-container-low p-4 font-body-md text-body-md leading-relaxed text-on-surface shadow-sm">
              {body ? highlight(body, t.keywordsHighlighted) : <span className="text-secondary">Loading message…</span>}
            </div>
            {failed && !detail && (
              <LoadError className="mt-space-sm" message="Only a preview is shown: the full message didn’t load." onRetry={onRetry} />
            )}
            {moreMessages > 0 && (
              <Link to={`/tickets/${t._id}`} className="mt-2 inline-flex items-center gap-1 font-label-sm text-label-sm text-primary hover:underline">
                +{moreMessages} more {moreMessages === 1 ? 'message' : 'messages'} in this thread
                <Icon name="arrow_forward" size={14} />
              </Link>
            )}
          </div>

          <div className="flex flex-col gap-2 rounded-xl bg-surface-container-high/60 p-space-md dark:bg-surface-container">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 font-label-xs text-label-xs font-semibold uppercase tracking-wider text-secondary">
                <Icon name="data_object" size={14} className="text-primary" /> Grounding metadata
              </span>
              <span
                className={`rounded-full px-2 font-label-xs text-label-xs font-medium ${
                  a.kbEntryId ? 'bg-success-container text-on-success-container' : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {a.kbEntryId ? 'KB answer matched' : 'No KB match'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {[
                { label: 'Detected intent', value: categoryLabel(t.category) },
                { label: 'Knowledge base', value: a.kbEntryId || '—', mono: true },
                { label: 'Priority', value: p.long, className: ['critical', 'high'].includes(t.priority) ? 'text-error dark:text-critical' : '' },
                {
                  label: 'SLA',
                  value: sla.ms == null ? '—' : sla.level === 'breached' ? `Breached ${formatCountdown(sla.ms)} ago` : `${formatCountdown(sla.ms)} left`,
                  className: ['breached', 'risk'].includes(sla.level) ? 'text-error dark:text-critical tnum' : 'tnum',
                },
              ].map((cell) => (
                <div key={cell.label} className="flex flex-col rounded-lg bg-surface-container-lowest p-2 shadow-sm dark:bg-surface-container-high dark:shadow-none">
                  <span className="font-label-xs text-label-xs text-secondary">{cell.label}</span>
                  <span className={`truncate font-semibold ${cell.mono ? 'font-mono text-label-sm text-primary' : 'font-label-sm text-label-sm text-on-surface'} ${cell.className || ''}`}>
                    {cell.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-surface-container-low px-3 py-2 text-secondary">
            <div className="flex items-center gap-2">
              <Icon name="menu_book" size={18} />
              <span className="font-body-sm text-body-sm">
                Draft source:{' '}
                <strong className="text-on-surface">
                  {a.draftSource === 'llm' ? 'KB answer, personalised by AI' : a.draftSource === 'kb' ? 'Knowledge-base answer' : 'None'}
                </strong>
              </span>
            </div>
            <Link to={`/tickets/${t._id}`} className="font-label-xs text-label-xs font-semibold text-primary hover:underline">
              Open full ticket
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-space-md bg-surface-container-lowest p-space-lg">
          <div className="flex flex-wrap items-center justify-between gap-x-space-md gap-y-1">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 whitespace-nowrap font-label-xs text-label-xs font-semibold uppercase tracking-wider text-primary">
                <Icon name="auto_awesome" size={16} /> AI-generated draft response
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-label-xs text-label-xs font-semibold ${
                  edited ? 'bg-warning-container text-on-warning-container' : 'bg-secondary-container text-on-secondary-container'
                }`}
              >
                {edited ? 'Edited' : 'Editable'}
              </span>
            </div>
            <span className="tnum whitespace-nowrap font-mono text-label-xs text-secondary">
              {words} words · ~{Math.max(5, Math.round((words / 220) * 60))}s read
            </span>
          </div>

          {a.reason && (
            <div className="flex items-start gap-2 rounded-lg bg-warning-container px-3 py-space-sm text-on-warning-container shadow-sm">
              <Icon name="psychology" size={18} className="mt-0.5 shrink-0" />
              <div className="font-body-sm text-body-sm leading-snug">
                <strong className="font-label-sm text-label-sm font-semibold">Why {pct != null ? `${pct}% confidence` : 'is this here'}?</strong> {a.reason}
              </div>
            </div>
          )}

          <div className="flex flex-1 flex-col rounded-xl bg-surface-container-low shadow-inner transition-all focus-within:bg-surface-container-lowest focus-within:shadow-md focus-within:ring-1 focus-within:ring-primary-container dark:bg-surface">
            <div className="flex items-center justify-between rounded-t-xl bg-surface-container px-4 py-2">
              <span className="flex items-center gap-1 font-label-xs text-label-xs text-secondary">
                <Icon name="mail" size={14} /> Plain-text email to {t.customerEmail}
              </span>
              {edited && draft && (
                <button type="button" onClick={() => setText(t.replyDraft)} className="flex items-center gap-1 font-label-xs text-label-xs font-semibold text-primary hover:underline">
                  <Icon name="restart_alt" size={14} /> Reset to AI draft
                </button>
              )}
            </div>
            <label htmlFor="draft-editor" className="sr-only">
              Reply to {displayName(t)}
            </label>
            <textarea
              id="draft-editor"
              ref={editorRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  onApprove();
                }
              }}
              placeholder="The AI found no knowledge-base answer for this one. Write the reply here."
              className="min-h-[260px] w-full flex-1 resize-y bg-transparent p-4 font-body-md text-body-md leading-relaxed text-on-surface placeholder:text-muted focus:outline-none"
            />
          </div>
        </div>
      </div>
    </article>
  );
}

function ActionBar({ onApprove, onEdit, onReject, onSkip, disabled }) {
  return (
    <div className="card flex flex-col gap-space-sm p-space-md shadow-md dark:shadow-none">
      <div className="flex flex-col items-stretch justify-between gap-space-md sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onApprove}
            disabled={disabled}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 font-headline-sm text-headline-sm font-semibold text-white shadow-md transition-all hover:bg-emerald-700 hover:shadow-lg active:scale-[0.98] disabled:opacity-50"
          >
            <Icon name="check_circle" />
            Approve &amp; Send
            <Kbd className="ml-1 bg-emerald-700 text-white">A</Kbd>
          </button>
          <button
            type="button"
            onClick={onEdit}
            disabled={disabled}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-surface-container-lowest px-5 py-3 font-headline-sm text-headline-sm font-medium text-on-surface shadow-sm transition-all hover:bg-surface-container-high disabled:opacity-50 dark:border dark:border-line"
          >
            <Icon name="edit_note" className="text-secondary" />
            Edit Draft
            <Kbd className="ml-1 bg-surface-container-high text-secondary">E</Kbd>
          </button>
          <button
            type="button"
            onClick={onReject}
            disabled={disabled}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-error-container/30 px-4 py-3 font-headline-sm text-headline-sm font-medium text-on-error-container transition-all hover:bg-error-container disabled:opacity-50"
          >
            <Icon name="block" />
            Reject → Escalate
            <Kbd className="ml-1 bg-error-container text-on-error-container">R</Kbd>
          </button>
        </div>
        <button
          type="button"
          onClick={onSkip}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 self-end rounded-lg px-4 py-2.5 font-label-md text-label-md text-secondary transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50 sm:self-auto"
        >
          Skip to Next
          <Icon name="arrow_forward" size={18} />
          <Kbd className="bg-surface-container text-secondary">J</Kbd>
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 font-label-xs text-label-xs text-secondary">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-on-surface">Keyboard workflow:</span>
          <span>
            <Kbd>A</Kbd> Approve &amp; Send
          </span>
          <span>
            <Kbd>E</Kbd> Edit draft
          </span>
          <span>
            <Kbd>R</Kbd> Reject &amp; Escalate
          </span>
          <span>
            <Kbd>J</Kbd> Next
          </span>
          <span>
            <Kbd>K</Kbd> Previous
          </span>
          <span>
            <Kbd>Esc</Kbd> Leave editor
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500 motion-safe:animate-pulse" />
          Auto-advance enabled
        </div>
      </div>
    </div>
  );
}

/** Right rail: the queue (approval_queue_ai_response_verification "Incoming Drafts"). */
function QueueRail({ items, currentId, onPick, session }) {
  const rate = session.uneditedRate;
  return (
    <aside className="flex flex-col gap-space-md" aria-label="Queue">
      <div className="card flex items-center justify-between p-space-md">
        <div className="flex items-center gap-2">
          <Icon name="view_agenda" className="text-secondary" />
          <h2 className="font-headline-sm text-headline-sm text-on-surface">Incoming Drafts</h2>
        </div>
        <span className="rounded-full bg-secondary-container px-2 font-mono text-label-xs text-on-secondary-container">{items.length} remaining</span>
      </div>
      <ol className="flex flex-col gap-space-sm">
        {items.slice(0, 8).map((t) => {
          const active = t._id === currentId;
          const pct = t.confidence != null ? Math.round(t.confidence * 100) : null;
          return (
            <li key={t._id}>
              <button
                type="button"
                onClick={() => onPick(t._id)}
                aria-current={active || undefined}
                className={`flex w-full flex-col gap-1.5 rounded-xl p-space-md text-left transition-colors ${
                  active
                    ? 'bg-ai-container/70 shadow-sm ring-1 ring-ai-line'
                    : 'bg-surface-container-lowest shadow-sm hover:bg-surface-container-low dark:border dark:border-line'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-primary-container' : 'bg-surface-container-highest'}`} />
                    <span className="truncate font-label-md text-label-md font-semibold text-on-surface">{displayName(t)}</span>
                  </span>
                  {active ? (
                    <span className="shrink-0 rounded bg-primary-container px-1.5 font-label-xs text-label-xs font-semibold text-on-primary">Now reviewing</span>
                  ) : (
                    <span className="shrink-0 rounded bg-surface-container px-1.5 font-label-xs text-label-xs text-secondary">{categoryLabel(t.category)}</span>
                  )}
                </div>
                <p className="line-clamp-2 font-body-sm text-body-sm text-on-surface-variant">“{t.subject}”</p>
                <div className="flex items-center justify-between font-label-xs text-label-xs">
                  <span className="font-mono text-secondary">{t.ticketNumber}</span>
                  {pct != null && <span className="tnum font-mono font-semibold text-primary">{pct}% confidence</span>}
                </div>
              </button>
            </li>
          );
        })}
      </ol>
      {items.length > 8 && <p className="px-1 font-label-xs text-label-xs text-secondary">+{items.length - 8} more in queue</p>}
      <div className="card flex flex-col gap-2 p-space-md">
        <div className="flex items-center justify-between">
          <span className="font-label-sm text-label-sm font-semibold text-on-surface">Shift quality</span>
          <span className="tnum font-mono text-label-sm font-semibold text-primary">{rate == null ? '—' : `${Math.round(rate * 100)}%`}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
          <div className="h-full rounded-full bg-primary-container transition-all" style={{ width: `${Math.round((rate ?? 0) * 100)}%` }} />
        </div>
        <p className="font-label-xs text-label-xs text-secondary">
          {rate == null
            ? 'Share of AI drafts sent without edits appears after your first approval.'
            : `AI drafts sent without edits: ${session.approved} of ${session.approved + session.edited} this shift.`}
        </p>
      </div>
    </aside>
  );
}

export default function ApprovalQueuePage() {
  const toast = useToast();
  const session = useReviewSession();
  const now = useNow(1000);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [category, setCategory] = useState('all');
  const [focusId, setFocusId] = useState(null);
  const [details, setDetails] = useState({});
  const [failedIds, setFailedIds] = useState({});
  const [texts, setTexts] = useState({});
  const editorRef = useRef(null);
  const focusStart = useRef(0);
  const lastIndex = useRef(0);
  const inflight = useRef(new Set());

  const load = useCallback(async () => {
    try {
      const res = await ticketsApi.list({ status: 'pending_approval', sort: 'sla', limit: 100 });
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

  // Drafts with a pending (undoable) send/reject leave the queue immediately
  const queue = useMemo(() => items.filter((t) => !toast.pendingIds.has(t._id)), [items, toast.pendingIds]);
  const counts = useMemo(() => {
    const c = {};
    for (const t of queue) c[t.category || 'general'] = (c[t.category || 'general'] || 0) + 1;
    return c;
  }, [queue]);
  const visible = useMemo(() => (category === 'all' ? queue : queue.filter((t) => (t.category || 'general') === category)), [queue, category]);

  // Focused card: the chosen one, else whatever now sits where the last one was
  let index = visible.findIndex((t) => t._id === focusId);
  if (index === -1 && visible.length) index = Math.min(lastIndex.current, visible.length - 1);
  const current = index > -1 ? visible[index] : null;
  const currentId = current?._id;

  useEffect(() => {
    setTicketList(visible.map((t) => t._id), '/approvals', 'Approval Queue');
  }, [visible]);

  const ensureDetail = useCallback((id) => {
    if (!id || inflight.current.has(id)) return;
    inflight.current.add(id);
    setFailedIds((f) => ({ ...f, [id]: false }));
    ticketsApi
      .get(id)
      .then((full) => {
        setDetails((d) => ({ ...d, [id]: full }));
        setTexts((tx) => (tx[id] != null ? tx : { ...tx, [id]: initialText(full) }));
      })
      .catch(() => {
        inflight.current.delete(id);
        setFailedIds((f) => ({ ...f, [id]: true }));
      });
  }, []);

  // New card in focus: restart the review timer, load it and the next one
  useEffect(() => {
    if (!currentId) return;
    lastIndex.current = index;
    focusStart.current = Date.now();
    ensureDetail(currentId);
    ensureDetail(visible[index + 1]?._id);
  }, [currentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const text = currentId ? (texts[currentId] ?? current.replyDraft ?? '') : '';
  const setText = (value) => setTexts((tx) => ({ ...tx, [currentId]: value }));

  const go = (delta) => {
    if (!visible.length) return;
    const next = visible[Math.min(visible.length - 1, Math.max(0, index + delta))];
    setFocusId(next._id);
  };
  // After acting on a card, focus the next one (or the previous if it was last)
  const advanceFrom = (i) => {
    const next = visible[i + 1] || visible[i - 1];
    setFocusId(next?._id ?? null);
    lastIndex.current = i;
  };

  const approve = () => {
    if (!current) return;
    const t = current;
    const body = text.trim();
    if (!body) {
      toast.show({ message: 'Write a reply before sending.', tone: 'error' });
      editorRef.current?.focus();
      return;
    }
    const edited = body !== (t.replyDraft || '').trim();
    const kind = edited ? 'edited' : 'approved';
    const ms = Date.now() - focusStart.current;
    if (edited) saveDraft(t._id, text); // Undo brings the edit back
    session.record({ [kind]: 1, totalMs: ms });
    advanceFrom(index);
    const restore = () => {
      session.record({ [kind]: -1, totalMs: -ms });
      setFocusId(t._id);
    };
    toast.runWithUndo({
      message: `Sent to ${shortName(t)}`,
      tone: 'sent',
      ticketIds: [t._id],
      commit: async (o) => {
        const res = await ticketsApi.approve(t._id, edited ? body : undefined, o);
        clearSavedDraft(t._id);
        return res;
      },
      onUndo: restore,
      onError: restore,
    });
  };

  const reject = () => {
    if (!current) return;
    const t = current;
    const ms = Date.now() - focusStart.current;
    session.record({ rejected: 1, totalMs: ms });
    advanceFrom(index);
    const restore = () => {
      session.record({ rejected: -1, totalMs: -ms });
      setFocusId(t._id);
    };
    toast.runWithUndo({
      message: `Draft rejected · ${t.ticketNumber} escalated to Tier 2`,
      ticketIds: [t._id],
      commit: (o) => ticketsApi.reject(t._id, undefined, o),
      onUndo: restore,
      onError: restore,
    });
  };

  const edit = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  };

  useHotkeys({
    a: approve,
    e: edit,
    r: reject,
    j: () => go(1),
    k: () => go(-1),
    ArrowRight: () => go(1),
    ArrowLeft: () => go(-1),
    Escape: { allowInInput: true, handler: () => document.activeElement === editorRef.current && editorRef.current.blur() },
  });

  const tabs = [
    { value: 'all', label: 'All Drafts', count: queue.length },
    ...Object.keys(counts)
      .sort((a, b) => counts[b] - counts[a])
      .map((c) => ({ value: c, label: categoryLabel(c), count: counts[c] })),
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-space-lg p-margin-desktop">
      {/* Header & progress */}
      <div className="flex flex-col gap-space-md">
        <div className="flex flex-col justify-between gap-space-md lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-primary-container px-2 py-0.5 font-label-xs text-label-xs font-semibold uppercase tracking-wider text-on-primary">
                Verification Desk
              </span>
              <span className="font-mono text-label-xs text-secondary">QUEUE · PENDING APPROVAL</span>
            </div>
            <h1 className="mt-1 font-headline-lg text-headline-lg tracking-tight text-on-surface">Approval Queue</h1>
            <p className="mt-0.5 font-body-sm text-body-sm text-secondary">
              AI drafts that need a human check before they’re emailed to the customer.
            </p>
          </div>
          <Progress reviewed={session.reviewed} remaining={queue.length} avgMs={session.avgMs} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-space-sm pt-2">
          <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Category">
            {tabs.map((tab) => {
              const active = category === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(tab.value)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 font-label-sm text-label-sm shadow-sm transition-colors ${
                    active
                      ? 'bg-primary-container font-medium text-on-primary'
                      : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-high dark:border dark:border-line'
                  }`}
                >
                  {tab.label}
                  <span className={`rounded-full px-1.5 font-mono text-label-xs ${active ? 'bg-surface-container-lowest/20' : 'bg-surface-container-high text-secondary'}`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
          {current && (
            <div className="flex items-center gap-3">
              <span className="tnum hidden font-label-xs text-label-xs text-secondary sm:inline">
                Active card: <strong className="text-on-surface">{index + 1} of {visible.length}</strong>
              </span>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => go(-1)} disabled={index <= 0} title="Previous draft (K)" aria-label="Previous draft" className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container-lowest text-secondary shadow-sm hover:text-on-surface disabled:opacity-40 dark:border dark:border-line">
                  <Icon name="arrow_back" size={18} />
                </button>
                <button type="button" onClick={() => go(1)} disabled={index >= visible.length - 1} title="Next draft (J)" aria-label="Next draft" className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container-lowest text-secondary shadow-sm hover:text-on-surface disabled:opacity-40 dark:border dark:border-line">
                  <Icon name="arrow_forward" size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {status === 'loading' ? (
        <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-12" aria-busy="true">
          <div className="card h-[540px] animate-pulse xl:col-span-8" />
          <div className="card h-[540px] animate-pulse xl:col-span-4" />
        </div>
      ) : status === 'error' ? (
        <div className="card flex flex-col items-center gap-space-md py-16 text-center" role="alert">
          <Icon name="cloud_off" size={28} className="text-critical" />
          <p className="font-body-md text-body-md text-on-surface">Couldn’t load the queue: {error?.message}</p>
          <button type="button" className="btn-secondary" onClick={load}>
            Try again
          </button>
        </div>
      ) : !queue.length ? (
        <AllCaughtUp session={session} />
      ) : !current ? (
        <div className="card flex flex-col items-center gap-space-sm py-16 text-center">
          <Icon name="task_alt" size={28} className="text-success" />
          <p className="font-headline-sm text-headline-sm text-on-surface">No drafts left in {categoryLabel(category)}</p>
          <button type="button" className="btn-secondary" onClick={() => setCategory('all')}>
            Show all drafts
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-space-lg xl:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-space-lg xl:col-span-8">
            <FocusCard
              key={currentId}
              ticket={details[currentId] ? { ...current, ...details[currentId] } : current}
              detail={details[currentId]}
              failed={failedIds[currentId]}
              onRetry={() => ensureDetail(currentId)}
              text={text}
              setText={setText}
              editorRef={editorRef}
              now={now}
              onApprove={approve}
            />
            <ActionBar onApprove={approve} onEdit={edit} onReject={reject} onSkip={() => go(1)} disabled={!current} />
          </div>
          <div className="xl:col-span-4">
            <QueueRail items={visible} currentId={currentId} onPick={setFocusId} session={session} />
          </div>
        </div>
      )}
    </div>
  );
}
