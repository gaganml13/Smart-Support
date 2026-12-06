import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/ui/Icon';
import { CATEGORIES, SENTIMENT_META, categoryLabel, priorityMeta, statusBadge, timeAgo } from '../../lib/tickets';

const CardTitle = ({ icon, iconClass, title, children }) => (
  <div className="flex items-center justify-between gap-2">
    <div className="flex items-center gap-2">
      <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${iconClass}`}>
        <Icon name={icon} size={18} />
      </span>
      <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">{title}</h2>
    </div>
    {children}
  </div>
);

/** AI Analysis: category + confidence, priority, sentiment, keywords, correction. */
export function AiAnalysisCard({ ticket, onCorrect, correcting }) {
  const conf = ticket.confidence != null ? Math.round(ticket.confidence * 100) : null;
  const p = priorityMeta(ticket.priority);
  const sentiment = SENTIMENT_META[ticket.sentiment];
  const keywords = ticket.keywordsHighlighted || [];
  const correction = ticket.agentCorrection;
  const classified = Boolean(ticket.category);

  return (
    <article className="card flex flex-col gap-space-md p-space-lg">
      <CardTitle icon="psychology" iconClass="bg-primary-fixed text-primary dark:bg-ai-container dark:text-on-ai-container" title="AI Analysis">
        {conf != null && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary-fixed/80 px-2.5 py-0.5 font-label-xs text-label-xs font-semibold text-primary dark:bg-ai-container dark:text-on-ai-container">
            <Icon name="verified" size={13} />
            SupportIQ triage · {conf}%
          </span>
        )}
      </CardTitle>

      <div className="grid grid-cols-2 gap-space-sm">
        <div className="flex flex-col gap-1 rounded-lg bg-surface-container-low p-3">
          <span className="font-label-xs text-label-xs uppercase tracking-wider text-secondary">Predicted Category</span>
          <span className="font-label-md text-label-md font-semibold text-on-surface">
            {classified ? categoryLabel(ticket.category) : 'Not classified'}
          </span>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
            <div className="h-full rounded-full bg-primary transition-[width] dark:bg-primary-container" style={{ width: `${conf ?? 0}%` }} />
          </div>
          <span className="mt-0.5 font-label-xs text-label-xs text-secondary">
            {conf != null ? `${conf}% confidence score` : 'ML service did not classify this ticket'}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-lg bg-surface-container-low p-3">
          <span className="font-label-xs text-label-xs uppercase tracking-wider text-secondary">Priority &amp; Urgency</span>
          <span className={`font-label-md text-label-md font-semibold ${ticket.priority === 'critical' ? 'text-error dark:text-critical' : ticket.priority === 'high' ? 'text-on-warning-container' : 'text-on-surface'}`}>
            {p.long}
          </span>
          <div className="mt-1 flex items-center gap-1 font-label-xs text-label-xs text-on-surface-variant">
            <span>Sentiment:</span>
            <span className="font-semibold text-on-surface">
              {sentiment ? `${sentiment.label} ${sentiment.emoji}` : 'Unknown'}
            </span>
          </div>
          <span className="mt-0.5 font-label-xs text-label-xs text-secondary">
            {ticket.sentiment === 'negative' && ['critical', 'high'].includes(ticket.priority)
              ? 'Unhappy customer, act fast'
              : `SLA window for ${ticket.priority} priority`}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 rounded-xl bg-surface-container-low/70 p-3.5">
        <div className="flex items-center justify-between">
          <span className="font-label-sm text-label-sm font-semibold text-on-surface">Why was this categorized?</span>
          <span className="font-label-xs text-label-xs text-secondary">
            {keywords.length} text {keywords.length === 1 ? 'signal' : 'signals'}
          </span>
        </div>
        {keywords.length ? (
          <>
            <p className="font-body-sm text-body-sm text-secondary">
              These words weighed most in the model’s decision. They’re highlighted in the message.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {keywords.map((k, i) => (
                <span
                  key={k}
                  className={`rounded px-1.5 py-0.5 font-mono text-label-xs font-semibold ${
                    i === 0 ? 'bg-error-container text-error dark:text-on-critical-container' : i === 1 ? 'bg-primary-fixed text-primary dark:bg-ai-container dark:text-on-ai-container' : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {k}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="font-body-sm text-body-sm text-secondary">No keyword signals were recorded for this ticket.</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5 pt-2">
        <div className="flex items-center justify-between">
          <label htmlFor="categoryCorrection" className="font-label-xs text-label-xs font-semibold uppercase tracking-wider text-secondary">
            Correct AI – helps it learn
          </label>
          <span className="font-label-xs text-label-xs text-primary">Active Learning</span>
        </div>
        <div className="relative">
          <select
            id="categoryCorrection"
            value={ticket.category || ''}
            disabled={correcting}
            onChange={(e) => onCorrect(e.target.value)}
            className="h-9 w-full cursor-pointer appearance-none rounded-lg bg-surface-container-low px-3 pr-8 font-label-md text-label-md text-on-surface transition-all focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60 dark:border dark:border-line"
          >
            {!ticket.category && <option value="">Choose a category…</option>}
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
                {c === ticket.category ? ' (Current)' : ''}
              </option>
            ))}
          </select>
          <Icon name="expand_more" size={18} className="pointer-events-none absolute right-2.5 top-2.5 text-secondary" />
        </div>
        <p className="font-label-xs text-label-xs text-secondary">
          {correction?.originalCategory && correction.originalCategory !== ticket.category
            ? `Corrected from “${categoryLabel(correction.originalCategory)}”${correction.correctedBy?.name ? ` by ${correction.correctedBy.name}` : ''}. Used to retrain the classifier.`
            : 'Corrections are saved as training data for the next model.'}
        </p>
      </div>
    </article>
  );
}

const ROUTE_LABELS = {
  auto_reply: { label: 'Auto-reply', className: 'bg-success-container text-on-success-container' },
  review: { label: 'Human review', className: 'bg-ai-container text-on-ai-container' },
  escalate: { label: 'Escalated', className: 'bg-warning-container text-on-warning-container' },
};

const Row = ({ label, value, mono, badge }) => (
  <div className="flex items-center justify-between gap-space-sm rounded-lg bg-surface-container-low p-2.5">
    <div className="flex min-w-0 flex-col">
      <span className="font-label-xs text-label-xs font-semibold uppercase text-secondary">{label}</span>
      <span className={`break-words text-on-surface ${mono ? 'font-mono text-label-sm font-semibold' : 'font-label-sm text-label-sm'}`}>{value}</span>
    </div>
    {badge}
  </div>
);

/** Automation & grounding: the pipeline's route, reason, draft source and any failures. */
export function AutomationCard({ ticket }) {
  const a = ticket.automation;
  if (!a) return null;
  const route = ROUTE_LABELS[a.route];
  const running = a.state === 'queued' || a.state === 'running';

  return (
    <article className="card flex flex-col gap-space-sm p-space-lg">
      <CardTitle icon="account_tree" iconClass="bg-surface-container-high text-secondary" title="Automation & Grounding">
        <span
          className={`rounded-full px-2 py-0.5 font-label-xs text-label-xs font-semibold ${
            running ? 'bg-ai-container text-on-ai-container' : 'bg-success-container text-on-success-container'
          }`}
        >
          {running ? 'Processing…' : 'Pipeline done'}
        </span>
      </CardTitle>
      <div className="flex flex-col gap-2 pt-1">
        {route && (
          <Row
            label="Routing decision"
            value={a.reason || '—'}
            badge={<span className={`shrink-0 rounded px-2 py-0.5 font-label-xs text-label-xs font-semibold ${route.className}`}>{route.label}</span>}
          />
        )}
        <Row
          label="Reply draft"
          value={a.draftSource === 'llm' ? 'KB answer personalised by LLM' : a.draftSource === 'kb' ? 'Knowledge-base answer' : 'No KB answer matched'}
          badge={
            a.kbEntryId && (
              <span className="shrink-0 rounded bg-primary-fixed/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary dark:bg-ai-container dark:text-on-ai-container">
                {a.kbEntryId}
              </span>
            )
          }
        />
        {a.mlCategory && a.mlCategory !== ticket.category && !ticket.agentCorrection && (
          <Row label="Model label" value={a.mlCategory} mono />
        )}
        {a.reviewAction && (
          <Row
            label="Agent decision"
            value={`${a.reviewAction.replace('_', ' ')}${a.reviewedAt ? ` · ${timeAgo(a.reviewedAt)}` : ''}`}
          />
        )}
        {a.issues?.map((issue) => (
          <div key={issue} className="flex items-start gap-2 rounded-lg bg-warning-container p-2.5 font-label-sm text-label-sm text-on-warning-container">
            <Icon name="warning" size={16} className="mt-px shrink-0" />
            {issue}
          </div>
        ))}
      </div>
    </article>
  );
}

/** Similar past tickets (collapsible), from the ML /similar step. */
export function SimilarTickets({ tickets = [] }) {
  const [open, setOpen] = useState(true);
  return (
    <article className="card flex flex-col gap-space-sm p-space-lg">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full select-none items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-container-high text-secondary">
            <Icon name="find_in_page" size={18} />
          </span>
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">Similar past tickets</h2>
          <span className="rounded-full bg-surface-container-high px-1.5 font-label-xs text-label-xs font-semibold text-on-surface-variant">
            {tickets.length} matched
          </span>
        </div>
        <Icon name="expand_more" size={20} className={`text-secondary transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="flex flex-col gap-2 pt-2">
          {tickets.length ? (
            tickets.map((s) => {
              const badge = statusBadge(s);
              return (
                <Link
                  key={s._id}
                  to={`/tickets/${s._id}`}
                  className="group flex flex-col gap-1 rounded-lg bg-surface-container-low p-2.5 transition-colors hover:bg-surface-container"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-label-xs text-label-xs font-semibold text-primary group-hover:underline">#{s.ticketNumber}</span>
                    <span className="rounded bg-surface-container px-1.5 font-label-xs text-label-xs font-semibold text-secondary">
                      {categoryLabel(s.category)} · {timeAgo(s.createdAt)}
                    </span>
                  </div>
                  <p className="line-clamp-1 font-body-sm text-body-sm font-medium text-on-surface">{s.subject}</p>
                  <div className="flex items-center gap-1.5 font-label-xs text-label-xs text-secondary">
                    <span className={`h-1.5 w-1.5 rounded-full ${['resolved', 'auto_resolved'].includes(s.status) ? 'bg-success' : 'bg-secondary'}`} />
                    {badge.label}
                  </div>
                </Link>
              );
            })
          ) : (
            <p className="font-body-sm text-body-sm text-secondary">
              No similar resolved tickets yet. Matches appear once tickets like this one are resolved.
            </p>
          )}
        </div>
      )}
    </article>
  );
}
