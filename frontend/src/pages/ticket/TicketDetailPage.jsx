import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../../components/ui/Icon';
import { TICKETS_CHANGED, useToast } from '../../components/ui/Toaster';
import { useAuth } from '../../auth/AuthContext';
import useHotkeys from '../../hooks/useHotkeys';
import { ticketsApi, usersApi } from '../../lib/api';
import { SOURCE_META, categoryLabel, displayName, initials, isClosed, priorityMeta, statusBadge } from '../../lib/tickets';
import { getListLabel, getListUrl, neighbours } from '../../stores/ticketNavigation';
import SlaCountdown from './SlaCountdown';
import Thread from './Thread';
import Composer, { AiSuggestion, clearSavedDraft, initialText, saveDraft } from './Composer';
import { AiAnalysisCard, AutomationCard, SimilarTickets } from './InsightPanels';

const headerBtn =
  'inline-flex items-center gap-1.5 rounded-lg bg-surface-container-low px-3 py-1.5 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-40';

function AssignSelect({ ticket, onPick }) {
  const [users, setUsers] = useState([]);
  useEffect(() => {
    usersApi.list().then((r) => setUsers(r.users.filter((u) => u.isActive)), () => {});
  }, []);
  return (
    <select
      aria-label="Assign to"
      value={ticket.assignedTo?._id || ''}
      onChange={(e) => onPick(e.target.value ? users.find((u) => u._id === e.target.value) : null)}
      className="h-8 rounded-lg bg-surface-container-low px-2 font-label-md text-label-md text-on-surface"
    >
      <option value="">Unassigned</option>
      {users.map((u) => (
        <option key={u._id} value={u._id}>
          {u.name}
        </option>
      ))}
    </select>
  );
}

function Header({ ticket, nav, onBack, onStep, onAssign, onAssignTo, assignedToMe, canSelf, canAssign }) {
  const p = priorityMeta(ticket.priority);
  const badge = statusBadge(ticket);
  return (
    <header className="sticky top-16 z-20 flex w-full flex-col gap-space-sm bg-surface-container-lowest px-space-lg py-space-sm shadow-sm dark:border-b dark:border-line md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-space-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg bg-surface-container-low px-2.5 py-1.5 font-label-md text-label-md text-secondary transition-colors hover:bg-surface-container hover:text-on-surface"
        >
          <Icon name="arrow_back" size={18} />
          Back to {getListLabel()}
          <span className="ml-1 rounded bg-surface-container-highest px-1 font-mono text-label-xs text-secondary">Esc</span>
        </button>
        <div className="hidden h-4 w-px bg-surface-container-high sm:block" />
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 font-label-md text-label-md text-secondary">
          <button type="button" onClick={onBack} className="transition-colors hover:text-on-surface">
            {getListLabel()}
          </button>
          <span>/</span>
          <span>Tickets</span>
          <span>/</span>
          <span className="truncate font-semibold text-on-surface" aria-current="page">
            #{ticket.ticketNumber}
            {ticket.category ? ` · ${categoryLabel(ticket.category)}` : ''}
          </span>
        </nav>
        <div className="flex items-center gap-1.5 sm:ml-2">
          <SlaCountdown ticket={ticket} />
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-label-xs text-label-xs font-semibold ${
              ticket.priority === 'critical' ? 'bg-error-container/60 text-error dark:text-on-critical-container' : 'bg-surface-container-high text-on-surface-variant'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${ticket.priority === 'critical' ? 'bg-error dark:bg-critical' : 'bg-secondary'}`} />
            {badge.label} · Priority {p.long}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 self-end md:self-auto">
        {nav.index > -1 && (
          <>
            <span className="tnum hidden px-1 font-label-xs text-label-xs text-secondary lg:inline">
              {nav.index + 1} of {nav.total}
            </span>
            <button type="button" className={headerBtn} disabled={!nav.prev} onClick={() => onStep(nav.prev)} aria-label="Previous ticket (K)" title="Previous ticket (K)">
              <Icon name="keyboard_arrow_up" size={18} className="text-secondary" />
            </button>
            <button type="button" className={headerBtn} disabled={!nav.next} onClick={() => onStep(nav.next)} aria-label="Next ticket (J)" title="Next ticket (J)">
              <Icon name="keyboard_arrow_down" size={18} className="text-secondary" />
            </button>
          </>
        )}
        {!isClosed(ticket) && canAssign && <AssignSelect ticket={ticket} onPick={onAssignTo} />}
        {!isClosed(ticket) && canSelf && (
          <button type="button" className={headerBtn} onClick={onAssign}>
            <Icon name={assignedToMe ? 'person_remove' : 'person_add'} size={17} className="text-secondary" />
            {assignedToMe ? 'Unassign me' : ticket.assignedTo ? `Take over from ${ticket.assignedTo.name.split(' ')[0]}` : 'Assign to me'}
          </button>
        )}
      </div>
    </header>
  );
}

function CustomerCard({ ticket }) {
  const name = displayName(ticket);
  const source = SOURCE_META[ticket.source] || SOURCE_META.email;
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ticket.customerEmail);
      toast.show({ message: 'Email address copied', tone: 'success', duration: 2000 });
    } catch {
      toast.show({ message: 'Couldn’t copy. Select the address instead.', tone: 'error' });
    }
  };
  const history = ticket.customer || {};

  return (
    <article className="card p-space-lg">
      <div className="flex flex-col justify-between gap-space-md sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-space-md">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-fixed font-headline-md text-headline-md font-semibold text-primary shadow-sm dark:bg-ai-container dark:text-on-ai-container">
            {initials(name)}
          </div>
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-headline-sm text-headline-sm font-semibold text-on-surface">{name}</h1>
              {history.ticketCount > 3 && (
                <span className="inline-flex items-center rounded-full bg-secondary-fixed px-2 py-0.5 font-label-xs text-label-xs font-semibold text-on-secondary-fixed dark:bg-secondary-container dark:text-on-secondary-container">
                  Returning customer
                </span>
              )}
              {ticket.language && ticket.language !== 'en' && (
                <span className="rounded bg-surface-container-high px-1.5 font-label-xs text-label-xs uppercase text-secondary">{ticket.language}</span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-secondary">
              <span className="truncate font-body-sm text-body-sm text-on-surface-variant">{ticket.customerEmail}</span>
              <button type="button" onClick={copy} className="rounded p-0.5 transition-colors hover:text-primary" title="Copy email address" aria-label="Copy email address">
                <Icon name="content_copy" size={16} />
              </button>
            </div>
          </div>
        </div>
        <Link
          to={`/inbox?search=${encodeURIComponent(ticket.customerEmail)}&status=all&sort=newest`}
          className="inline-flex shrink-0 items-center gap-1 self-start font-label-md text-label-md text-primary transition-colors hover:text-on-primary-fixed-variant sm:self-center dark:hover:text-on-ai-container"
        >
          All tickets from this customer
          <Icon name="arrow_forward" size={16} />
        </Link>
      </div>
      <div className="mt-space-md flex flex-wrap items-center gap-2 rounded-lg bg-surface-container-low/60 p-2.5">
        {[
          { icon: 'history', text: `${history.ticketCount ?? 1} ${history.ticketCount === 1 ? 'ticket' : 'tickets'} total` },
          history.firstSeenAt && {
            icon: 'calendar_month',
            text: `Customer since: ${new Date(history.firstSeenAt).toLocaleDateString([], { month: 'short', year: 'numeric' })}`,
          },
          { icon: source.icon, text: `Via ${source.label}` },
          ticket.team?.name && { icon: 'groups', text: `${ticket.team.name} team` },
          ticket.assignedTo && { icon: 'person', text: `Assigned to ${ticket.assignedTo.name}` },
        ]
          .filter(Boolean)
          .map((chip) => (
            <span
              key={chip.text}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest px-2.5 py-1 font-label-xs text-label-xs text-on-surface shadow-sm dark:bg-surface-container"
            >
              <Icon name={chip.icon} size={15} className="text-secondary" />
              {chip.text}
            </span>
          ))}
      </div>
    </article>
  );
}

function Skeleton() {
  return (
    <div className="grid grid-cols-1 items-start gap-space-lg px-space-lg py-space-lg lg:grid-cols-12" aria-busy="true">
      <div className="flex flex-col gap-space-md lg:col-span-7">
        {[120, 260, 300].map((h) => (
          <div key={h} className="card animate-pulse" style={{ height: h }} />
        ))}
      </div>
      <div className="flex flex-col gap-space-md lg:col-span-5">
        {[340, 200].map((h) => (
          <div key={h} className="card animate-pulse" style={{ height: h }} />
        ))}
      </div>
    </div>
  );
}

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, can } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = neighbours(id);

  const load = useCallback(
    async ({ resetText = false } = {}) => {
      try {
        const t = await ticketsApi.get(id);
        setTicket(t);
        setError(null);
        if (resetText) setText(initialText(t));
      } catch (err) {
        setError(err);
      }
    },
    [id]
  );

  useEffect(() => {
    setTicket(null);
    setBusy(false);
    load({ resetText: true });
  }, [load]);

  // Refresh after an action on this ticket commits (keeps whatever is in the composer)
  useEffect(() => {
    const refresh = () => load();
    window.addEventListener(TICKETS_CHANGED, refresh);
    return () => window.removeEventListener(TICKETS_CHANGED, refresh);
  }, [load]);

  const back = () => navigate(getListUrl());
  const step = (to) => to && navigate(`/tickets/${to}`);
  // After closing a ticket, move on to the next one in the list (or back to the list)
  const moveOn = () => {
    const n = neighbours(id);
    if (n.next) navigate(`/tickets/${n.next}`, { replace: true });
    else if (n.prev) navigate(`/tickets/${n.prev}`, { replace: true });
    else back();
  };

  useHotkeys({
    Escape: {
      allowInInput: true,
      handler: () => {
        const el = document.activeElement;
        if (el && ['TEXTAREA', 'INPUT', 'SELECT'].includes(el.tagName)) el.blur();
        else back();
      },
    },
    j: () => step(nav.next),
    k: () => step(nav.prev),
  });

  if (error) {
    return (
      <div className="flex flex-col items-center gap-space-md px-space-lg py-24 text-center">
        <Icon name={error.status === 404 ? 'search_off' : 'cloud_off'} size={32} className="text-secondary" />
        <p className="font-headline-sm text-headline-sm text-on-surface">
          {error.status === 404 ? 'This ticket doesn’t exist.' : `Couldn’t load the ticket: ${error.message}`}
        </p>
        <div className="flex gap-space-sm">
          {error.status !== 404 && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                load({ resetText: true });
              }}
              className="btn-primary"
            >
              Retry
            </button>
          )}
          <button type="button" onClick={back} className="btn-secondary">
            Back to {getListLabel()}
          </button>
        </div>
      </div>
    );
  }
  if (!ticket) return <Skeleton />;

  const name = displayName(ticket);
  const t = ticket;
  const assignedToMe = t.assignedTo && String(t.assignedTo._id) === String(user?._id);
  const draft = t.replyDraft?.trim();

  const send = (raw, close) => {
    const body = raw.trim();
    if (!body) return;
    // With an AI draft: /approve records approved vs edited (for training); otherwise a manual reply
    const viaApprove = close && Boolean(draft) && can('tickets.approve');
    if (body !== draft) saveDraft(t._id, raw); // Undo after leaving the page restores the edit
    setBusy(true);
    toast.runWithUndo({
      message: `Sending reply to ${name}…`,
      doneMessage: close ? `Reply sent · ${t.ticketNumber} resolved` : `Reply sent to ${name}`,
      ticketIds: close ? [t._id] : [],
      commit: async (o) => {
        const res = viaApprove
          ? await ticketsApi.approve(t._id, body === draft ? undefined : body, o)
          : await ticketsApi.reply(t._id, body, close, o);
        clearSavedDraft(t._id);
        return res;
      },
      onCommit: () => setBusy(false),
      onUndo: () => setBusy(false),
      onError: () => setBusy(false),
    });
    if (close) moveOn();
  };

  const escalate = () => {
    toast.runWithUndo({
      message: `Escalating ${t.ticketNumber} to Tier 2…`,
      doneMessage: `${t.ticketNumber} escalated · team notified`,
      ticketIds: t.status === 'escalated' ? [] : [t._id],
      commit: (o) => ticketsApi.escalate(t._id, undefined, o),
    });
    moveOn();
  };

  const resolve = () => {
    toast.runWithUndo({
      message: `Resolving ${t.ticketNumber}…`,
      doneMessage: `${t.ticketNumber} resolved`,
      ticketIds: [t._id],
      commit: (o) => ticketsApi.update(t._id, { status: 'resolved' }, o),
    });
    moveOn();
  };

  const correct = (category) => {
    if (!category || category === t.category) return;
    const previous = { category: t.category, agentCorrection: t.agentCorrection };
    const revert = () => setTicket((cur) => (cur?._id === t._id ? { ...cur, ...previous } : cur));
    setTicket({
      ...t,
      category,
      agentCorrection: { ...t.agentCorrection, originalCategory: t.agentCorrection?.originalCategory ?? t.category, correctedBy: { name: user?.name } },
    });
    toast.runWithUndo({
      message: `Category changed to ${categoryLabel(category)}`,
      doneMessage: 'Correction saved · used to retrain the model',
      commit: (o) => ticketsApi.correctCategory(t._id, category, o),
      onUndo: revert,
      onError: revert,
    });
  };

  const assign = () => {
    const previous = t.assignedTo;
    const next = assignedToMe ? null : { _id: user._id, name: user.name, email: user.email };
    const revert = () => setTicket((cur) => (cur?._id === t._id ? { ...cur, assignedTo: previous } : cur));
    setTicket({ ...t, assignedTo: next });
    toast.runWithUndo({
      message: next ? `${t.ticketNumber} assigned to you` : `Unassigned from ${t.ticketNumber}`,
      commit: (o) => ticketsApi.update(t._id, { assignedTo: next ? next._id : null }, o),
      onUndo: revert,
      onError: revert,
    });
  };

  const assignTo = (next) => {
    const previous = t.assignedTo;
    const revert = () => setTicket((cur) => (cur?._id === t._id ? { ...cur, assignedTo: previous } : cur));
    setTicket({ ...t, assignedTo: next });
    toast.runWithUndo({
      message: next ? `${t.ticketNumber} assigned to ${next.name}` : `Unassigned from ${t.ticketNumber}`,
      commit: (o) => ticketsApi.update(t._id, { assignedTo: next ? next._id : null }, o),
      onUndo: revert,
      onError: revert,
    });
  };

  const differs = Boolean(draft) && text.trim() !== draft;

  return (
    <div className="flex w-full flex-col">
      <Header ticket={t} nav={nav} onBack={back} onStep={step} onAssign={assign} onAssignTo={assignTo} assignedToMe={assignedToMe} canSelf={can('tickets.reply')} canAssign={can('tickets.assign')} />
      <div className="flex-1 px-space-md py-space-lg sm:px-space-lg lg:px-margin-desktop">
        <div className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12">
          <section className="flex min-w-0 flex-col gap-space-md lg:col-span-7" aria-label="Conversation">
            <CustomerCard ticket={t} />
            <Thread ticket={t} />
            {draft && !isClosed(t) && <AiSuggestion ticket={t} differs={differs} onInsert={() => setText(t.replyDraft)} />}
            {can('tickets.reply') ? (
              <Composer ticket={t} text={text} setText={setText} onSend={send} onEscalate={escalate} onResolve={resolve} busy={busy} />
            ) : (
              <p className="card p-space-lg font-body-sm text-body-sm text-secondary">You have view-only access, so replying is turned off.</p>
            )}
          </section>
          <aside className="flex flex-col gap-space-md lg:col-span-5" aria-label="AI insights">
            <AiAnalysisCard ticket={t} onCorrect={correct} />
            <AutomationCard ticket={t} />
            <SimilarTickets tickets={t.similarTicketIds} />
          </aside>
        </div>
      </div>
    </div>
  );
}
