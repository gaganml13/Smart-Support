import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/ui/Icon';
import { isClosed } from '../../lib/tickets';

const draftKey = (id) => `siq-draft-${id}`;
/** Save an edit right away (before navigating), so Undo brings it back. */
export const saveDraft = (id, text) => {
  try {
    localStorage.setItem(draftKey(id), text);
  } catch {
    // storage unavailable
  }
};
export const clearSavedDraft = (id) => {
  try {
    localStorage.removeItem(draftKey(id));
  } catch {
    // storage unavailable
  }
};
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** AI Suggested Response (inbox_active_ticket_ai_copilot), shown above the composer. */
export function AiSuggestion({ ticket, differs, onInsert }) {
  const a = ticket.automation || {};
  const conf = ticket.confidence != null ? Math.round(ticket.confidence * 100) : null;
  return (
    <div className="relative flex flex-col gap-space-sm overflow-hidden rounded-xl bg-primary-fixed/20 p-space-md shadow-sm dark:bg-[#161f30] dark:shadow-glow dark:ring-1 dark:ring-primary-container/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary-container text-on-primary">
            <Icon name="auto_awesome" size={16} />
          </div>
          <span className="font-headline-sm text-headline-sm text-on-surface">AI Suggested Response</span>
          {conf != null && (
            <span className="rounded-full bg-success-container px-2 py-0.5 font-label-xs text-label-xs font-semibold text-on-success-container">
              {conf}% Confidence
            </span>
          )}
        </div>
        <span className="font-label-xs text-label-xs text-secondary">
          {a.draftSource === 'llm' ? 'Knowledge base answer, personalised by AI' : 'Knowledge base answer'}
        </span>
      </div>
      {a.kbEntryId && (
        <div className="flex flex-wrap items-center gap-2 font-label-xs text-label-xs text-secondary">
          <Icon name="menu_book" size={16} className="text-primary" />
          <span>Grounding source:</span>
          <span className="rounded bg-surface-container-lowest px-2 py-0.5 font-mono text-on-surface shadow-sm">{a.kbEntryId}</span>
        </div>
      )}
      <div className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-container-lowest p-3 font-body-sm text-body-sm leading-relaxed text-on-surface shadow-sm">
        {ticket.replyDraft}
      </div>
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="font-label-xs text-label-xs text-secondary">
          {differs ? 'Your reply differs from the suggestion.' : 'Already in the composer below.'}
        </span>
        <button
          type="button"
          onClick={onInsert}
          disabled={!differs}
          className="flex items-center gap-1.5 rounded-lg bg-primary-container px-3 py-1.5 font-label-sm text-label-sm font-medium text-on-primary shadow-sm transition-all hover:bg-primary disabled:cursor-default disabled:opacity-50 disabled:hover:bg-primary-container"
        >
          <Icon name="south" size={16} /> Insert into Composer
        </button>
      </div>
    </div>
  );
}

/**
 * Reply editor, prefilled with the AI draft (ticket_detail_marcus_vance "Reply Editor").
 * Edits are saved locally per ticket so leaving the page doesn't lose them.
 */
export default function Composer({ ticket, text, setText, onSend, onEscalate, onResolve, busy }) {
  const [sendAndClose, setSendAndClose] = useState(true);
  const [saved, setSaved] = useState(false);
  const ref = useRef(null);
  const latest = useRef({ id: ticket._id, text, draft: ticket.replyDraft });
  const hasDraft = Boolean(ticket.replyDraft);

  useEffect(() => {
    latest.current = { id: ticket._id, text, draft: ticket.replyDraft };
  });
  // Leaving within the autosave delay: keep the edit
  useEffect(
    () => () => {
      const { id, text: t, draft } = latest.current;
      if (t.trim() && t.trim() !== (draft || '').trim()) saveDraft(id, t);
    },
    [ticket._id]
  );
  const edited = hasDraft && text.trim() !== ticket.replyDraft.trim();

  // Autosave edits (debounced); drop the copy once it matches the AI draft again
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (text.trim() && text.trim() !== (ticket.replyDraft || '').trim()) {
          localStorage.setItem(draftKey(ticket._id), text);
          setSaved(true);
        } else {
          localStorage.removeItem(draftKey(ticket._id));
          setSaved(false);
        }
      } catch {
        // storage unavailable: nothing to show
      }
    }, 600);
    return () => clearTimeout(t);
  }, [text, ticket._id, ticket.replyDraft]);

  if (isClosed(ticket)) {
    return (
      <article className="card flex flex-col gap-space-sm p-space-lg">
        <div className="flex items-center gap-2 text-on-success-container">
          <Icon name="task_alt" size={20} />
          <span className="font-headline-sm text-headline-sm">
            {ticket.status === 'auto_resolved' ? 'Resolved automatically by AI' : 'Resolved'}
          </span>
        </div>
        <p className="font-body-sm text-body-sm text-secondary">
          The customer can reply to the last email to reopen this ticket.
        </p>
      </article>
    );
  }

  const send = () => onSend(text, sendAndClose);

  return (
    <article className="card relative flex flex-col gap-space-md overflow-hidden p-space-lg shadow-md dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex items-center gap-1 rounded-lg bg-surface-container-low p-1">
          <span className="flex items-center gap-1.5 rounded-md bg-surface-container-lowest px-3 py-1 font-label-sm text-label-sm font-semibold text-primary shadow-sm dark:bg-surface-container-high">
            <Icon name="mail" size={16} />
            Public Reply (Email)
          </span>
        </div>
        {hasDraft && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-fixed px-2.5 py-1 font-label-xs text-label-xs font-semibold text-primary dark:bg-ai-container dark:text-on-ai-container">
            <Icon name="auto_awesome" size={15} />
            {edited ? 'AI draft · edited' : 'AI Enhanced Draft Ready'}
          </div>
        )}
      </div>

      <div className="relative rounded-xl bg-surface-container-low/40 p-3 focus-within:ring-1 focus-within:ring-primary-container dark:bg-surface">
        <label htmlFor="reply" className="sr-only">
          Reply to customer
        </label>
        <textarea
          id="reply"
          ref={ref}
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              if (!busy && text.trim()) send();
            }
          }}
          placeholder={hasDraft ? '' : 'Write a reply to the customer…'}
          className="w-full resize-y bg-transparent font-body-md text-body-md leading-relaxed text-on-surface placeholder:text-muted focus:outline-none"
        />
        {saved && (
          <span className="pointer-events-none absolute bottom-2 right-3 rounded bg-surface-container-lowest/90 px-2 py-0.5 font-label-xs text-label-xs text-secondary shadow-sm">
            Draft auto-saved
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-space-sm pt-space-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={send}
            disabled={busy || !text.trim()}
            className="flex h-9 items-center gap-2 rounded-lg bg-primary px-4 font-label-md text-label-md font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-container active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-primary-container dark:hover:bg-[#6366f1]"
          >
            <Icon name="send" size={18} />
            Send Reply
            <span className="ml-0.5 font-mono text-label-xs font-normal opacity-75">{isMac ? '⌘↵' : 'Ctrl↵'}</span>
          </button>
          <button
            type="button"
            onClick={onEscalate}
            disabled={busy || ticket.status === 'escalated'}
            className="h-9 rounded-lg bg-surface-container-low px-3 font-label-md text-label-md font-medium text-on-surface transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ticket.status === 'escalated' ? 'Escalated' : 'Escalate to Tier 2'}
          </button>
          <button
            type="button"
            onClick={onResolve}
            disabled={busy}
            className="h-9 rounded-lg bg-surface-container-low px-3 font-label-md text-label-md text-secondary transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50"
          >
            Mark Resolved
          </button>
        </div>
        <label className="flex cursor-pointer select-none items-center gap-2 font-label-sm text-label-sm text-secondary">
          <input
            type="checkbox"
            checked={sendAndClose}
            onChange={(e) => setSendAndClose(e.target.checked)}
            className="h-4 w-4 cursor-pointer rounded accent-[rgb(var(--color-primary-container))]"
          />
          Send &amp; Close
        </label>
      </div>
    </article>
  );
}

/** Initial composer text: a locally saved edit, else the AI draft. */
export function initialText(ticket) {
  try {
    return localStorage.getItem(draftKey(ticket._id)) ?? ticket.replyDraft ?? '';
  } catch {
    return ticket.replyDraft ?? '';
  }
}
