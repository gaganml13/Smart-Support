import { Fragment } from 'react';
import Icon from '../../components/ui/Icon';
import { displayName, formatDateTime, initials, timeAgo } from '../../lib/tickets';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Wrap the AI's highlighted keywords in <mark> (case-insensitive). */
export function highlight(text, keywords = []) {
  const words = [...new Set(keywords.map((k) => String(k).trim()).filter((k) => k.length >= 3))].sort((a, b) => b.length - a.length);
  if (!words.length || !text) return text;
  const re = new RegExp(`(${words.map(escapeRegex).join('|')})`, 'gi');
  return text.split(re).map((part, i) =>
    i % 2 ? (
      <mark key={i} className="rounded bg-warning-container px-0.5 text-on-warning-container" title="AI keyword">
        {part}
      </mark>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

function Body({ text, keywords }) {
  const paragraphs = String(text || '').trim().split(/\n{2,}/);
  return (
    <div className="space-y-3 whitespace-pre-wrap break-words font-body-md text-body-md leading-relaxed text-on-surface">
      {paragraphs.map((p, i) => (
        <p key={i}>{highlight(p, keywords)}</p>
      ))}
    </div>
  );
}

// Who wrote a conversation entry: the customer, an agent, or the AI auto-reply
function authorOf(msg, ticket) {
  if (msg.from === 'ai') return 'ai';
  if (msg.from === 'agent') return 'agent';
  if (msg.from === 'customer' || msg.from?.toLowerCase() === ticket.customerEmail) return 'customer';
  return 'customer';
}

/** First inbound email, as the large card in ticket_detail_marcus_vance. */
function FirstMessage({ ticket, msg }) {
  const name = displayName(ticket);
  return (
    <article className="card relative flex flex-col gap-space-sm p-space-lg">
      <div className="flex items-start justify-between gap-space-sm">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-fixed font-label-md text-label-md font-semibold text-primary dark:bg-ai-container dark:text-on-ai-container">
            {initials(name)}
          </div>
          <div className="flex min-w-0 flex-col">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2">
              <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">{name}</span>
              <span className="truncate font-label-xs text-label-xs text-secondary">&lt;{ticket.customerEmail}&gt;</span>
            </div>
            <span className="font-label-xs text-label-xs text-secondary">
              {ticket.source === 'feedback' ? 'Via web feedback form' : 'To: Support inbox'}
            </span>
          </div>
        </div>
        <span className="shrink-0 font-label-xs text-label-xs text-secondary" title={new Date(msg.sentAt).toLocaleString()}>
          {formatDateTime(msg.sentAt)} ({timeAgo(msg.sentAt)})
        </span>
      </div>
      <div className="mt-1 rounded-lg bg-surface-container-low px-3 py-2">
        <span className="font-label-sm text-label-sm font-semibold uppercase tracking-wider text-secondary">Subject:</span>
        <span className="ml-1 font-body-md text-body-md font-medium text-on-surface">{ticket.subject}</span>
      </div>
      <div className="pt-2">
        <Body text={msg.body} keywords={ticket.keywordsHighlighted} />
      </div>
    </article>
  );
}

/** Follow-ups: customer replies left, our replies right (inbox_active_ticket_ai_copilot bubbles). */
function Bubble({ ticket, msg }) {
  const who = authorOf(msg, ticket);
  const outbound = who !== 'customer';
  const name = who === 'ai' ? 'SupportIQ AI' : who === 'agent' ? 'Support team' : displayName(ticket);
  return (
    <div className={`flex max-w-3xl items-start gap-space-md ${outbound ? 'flex-row-reverse self-end' : ''}`}>
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-label-sm text-label-sm font-semibold ${
          outbound ? 'bg-primary-container text-on-primary' : 'bg-surface-container-high text-on-surface'
        }`}
      >
        {who === 'ai' ? <Icon name="auto_awesome" size={18} /> : who === 'agent' ? <Icon name="support_agent" size={18} /> : initials(name)}
      </div>
      <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${outbound ? 'items-end' : ''}`}>
        <div className="flex items-baseline gap-2">
          <span className="font-label-sm text-label-sm font-semibold text-on-surface">{name}</span>
          <span className="font-label-xs text-label-xs text-secondary">
            {formatDateTime(msg.sentAt)}
            {outbound ? ' · sent by email' : ''}
          </span>
        </div>
        <div
          className={`w-full rounded-2xl p-space-md shadow-sm ${
            outbound ? 'rounded-tr-none bg-primary-fixed/40 dark:bg-ai-container' : 'rounded-tl-none bg-surface-container-low'
          }`}
        >
          <Body text={msg.body} keywords={outbound ? [] : ticket.keywordsHighlighted} />
        </div>
      </div>
    </div>
  );
}

/** Assignment history ("Assigned to Priya (Billing) by AI"): a slim line in the thread */
function SystemNote({ msg }) {
  return (
    <div className="flex items-center justify-center gap-2 font-label-xs text-label-xs text-secondary" title={new Date(msg.sentAt).toLocaleString()}>
      <span className="h-px flex-1 bg-line" />
      <Icon name="swap_horiz" size={14} />
      <span>
        {msg.body} · {formatDateTime(msg.sentAt)}
      </span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

const Entry = ({ ticket, msg }) => (msg.from === 'system' ? <SystemNote msg={msg} /> : <Bubble ticket={ticket} msg={msg} />);

/** "System event" bar: what the automation pipeline did (styled like the webhook event bar). */
function AutomationEvent({ ticket }) {
  const a = ticket.automation;
  if (!a?.finishedAt) return null;
  const routeLabel = { auto_reply: 'auto-replied', review: 'sent for approval', escalate: 'escalated' }[a.route] || 'triaged';
  return (
    <div className="flex items-center justify-between gap-space-sm rounded-lg bg-secondary-fixed/30 px-space-md py-2.5 font-body-sm text-body-sm text-on-secondary-fixed shadow-sm dark:bg-surface-container dark:text-on-surface">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary">
          <Icon name="bolt" size={14} />
        </span>
        <span className="min-w-0">
          <strong className="font-semibold">AI triage</strong> {routeLabel}
          {a.reason && <span className="text-secondary"> · {a.reason}</span>}
        </span>
      </div>
      <span className="shrink-0 font-label-xs text-label-xs text-secondary">{formatDateTime(a.finishedAt)}</span>
    </div>
  );
}

export default function Thread({ ticket }) {
  const conversation = ticket.conversation?.length
    ? ticket.conversation
    : [{ from: 'customer', body: ticket.body, sentAt: ticket.createdAt }];
  const [first, ...rest] = conversation;
  const triageAt = ticket.automation?.finishedAt ? new Date(ticket.automation.finishedAt).getTime() : null;

  // Put the triage event in time order among the replies
  const before = triageAt ? rest.filter((m) => new Date(m.sentAt).getTime() <= triageAt) : rest;
  const after = triageAt ? rest.filter((m) => new Date(m.sentAt).getTime() > triageAt) : [];

  return (
    <div className="flex flex-col gap-space-md">
      <FirstMessage ticket={ticket} msg={first} />
      {before.map((m, i) => (
        <Entry key={`b${i}`} ticket={ticket} msg={m} />
      ))}
      <AutomationEvent ticket={ticket} />
      {after.map((m, i) => (
        <Entry key={`a${i}`} ticket={ticket} msg={m} />
      ))}
    </div>
  );
}
