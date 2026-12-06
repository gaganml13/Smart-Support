// Toasts + "do it, with Undo" actions instead of confirm dialogs.
//
// runWithUndo() applies an action optimistically and only sends it to the API after a short
// window (5s). Undo inside the window cancels it completely, which matters for things that
// can't be reversed afterwards, like emailing a customer. If the page is closed while an
// action is pending, it's sent immediately with fetch keepalive so it isn't lost.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import useNow from '../../hooks/useNow';
import Icon from './Icon';

const ToastContext = createContext(null);
const UNDO_MS = 5000;
let nextId = 1;

/** Fired after an undoable action commits, so lists and counters can refetch. */
export const TICKETS_CHANGED = 'siq:tickets-changed';

const TONES = {
  info: { icon: 'info', color: 'text-inverse-primary' },
  success: { icon: 'check_circle', color: 'text-[#6ee7b7] dark:text-success' },
  error: { icon: 'error', color: 'text-[#fda4af] dark:text-critical' },
  pending: { icon: 'schedule_send', color: 'text-inverse-primary' },
  // "Draft sent to …" (approval queue design): green check in a soft circle
  sent: { icon: 'check', color: 'text-[#6ee7b7] dark:text-success', circle: 'bg-emerald-500/20' },
};

// "Undo (4s)": seconds left in the undo window
function UndoLabel({ label, endsAt }) {
  const now = useNow(250);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return `${label} (${left}s)`;
}

function ToastItem({ toast, onDismiss }) {
  const tone = TONES[toast.tone] || TONES.info;
  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto relative flex w-full max-w-md items-center gap-3 overflow-hidden rounded-xl bg-inverse-surface py-3 pl-4 pr-3 text-inverse-on-surface shadow-xl motion-safe:animate-[toast-in_160ms_ease-out] sm:min-w-[22rem]"
    >
      {tone.circle ? (
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${tone.circle}`}>
          <Icon name={tone.icon} size={16} className={tone.color} />
        </span>
      ) : (
        <Icon name={tone.icon} size={18} className={`shrink-0 ${tone.color}`} />
      )}
      <span className="min-w-0 flex-1 font-body-sm text-body-sm font-medium">{toast.message}</span>
      {toast.time && <span className="shrink-0 font-mono text-label-xs text-outline-variant">{toast.time}</span>}
      {toast.action && (
        <button
          type="button"
          onClick={toast.action.onClick}
          className="tnum shrink-0 rounded bg-inverse-on-surface/10 px-2 py-0.5 font-label-sm text-label-sm font-semibold text-inverse-primary transition-colors hover:bg-inverse-on-surface/20"
        >
          {toast.countdown ? <UndoLabel label={toast.action.label} endsAt={toast.endsAt} /> : toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss"
        className="shrink-0 rounded-md p-1 text-inverse-on-surface/60 hover:bg-inverse-on-surface/10 hover:text-inverse-on-surface"
      >
        <Icon name="close" size={16} />
      </button>
      {toast.countdown && (
        <span
          className="absolute bottom-0 left-0 h-0.5 bg-inverse-primary"
          style={{ animation: `toast-countdown ${toast.duration}ms linear forwards` }}
        />
      )}
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const timers = useRef(new Map()); // toast auto-dismiss timers
  const pending = useRef(new Map()); // key -> { timer, commit, ids }

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    ({ message, tone = 'info', duration = 4000, action, countdown = false, time }) => {
      const id = nextId++;
      const endsAt = Date.now() + duration;
      setToasts((ts) => [...ts.slice(-3), { id, message, tone, duration, action, countdown, endsAt, time }]);
      if (duration) timers.current.set(id, setTimeout(() => dismiss(id), duration));
      return id;
    },
    [dismiss]
  );

  const markPending = useCallback((ids, on) => {
    if (!ids?.length) return;
    setPendingIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  }, []);

  /**
   * @param {object} o
   * @param {string} o.message        shown while pending, e.g. "Reply to TKT-1001 sending…"
   * @param {(opts?: {keepalive?: boolean}) => Promise<any>} o.commit  the API call
   * @param {string} [o.doneMessage]  shown after it succeeds
   * @param {() => void} [o.onUndo]   restore local UI state
   * @param {(err: Error) => void} [o.onError]  commit failed: restore local UI state
   * @param {(result: any) => void} [o.onCommit] called after the API call succeeded
   * @param {string[]} [o.ticketIds]  hidden from lists while pending (see usePendingTicketIds)
   * @param {'pending'|'sent'} [o.tone] 'sent' = show it as done ("Sent · Undo"); it still only commits after the delay
   */
  const runWithUndo = useCallback(
    ({ message, commit, doneMessage, onUndo, onError, onCommit, ticketIds = [], delay = UNDO_MS, tone = 'pending' }) => {
      const key = nextId++;
      markPending(ticketIds, true);

      const finish = () => {
        pending.current.delete(key);
        markPending(ticketIds, false);
      };

      const toastId = show({
        message,
        tone,
        duration: delay,
        countdown: true,
        time: tone === 'sent' ? new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : undefined,
        action: {
          label: 'Undo',
          onClick: () => {
            const entry = pending.current.get(key);
            if (!entry) return; // already sent
            clearTimeout(entry.timer);
            finish();
            dismiss(toastId);
            onUndo?.();
            show({ message: 'Undone', tone: 'info', duration: 2000 });
          },
        },
      });

      const timer = setTimeout(async () => {
        if (!pending.current.has(key)) return;
        try {
          const result = await commit();
          finish();
          onCommit?.(result);
          window.dispatchEvent(new CustomEvent(TICKETS_CHANGED));
          if (doneMessage) show({ message: doneMessage, tone: 'success', duration: 3000 });
        } catch (err) {
          finish();
          onError?.(err);
          show({ message: err.message || 'Something went wrong', tone: 'error', duration: 7000 });
        }
      }, delay);

      pending.current.set(key, { timer, commit });
      return key;
    },
    [dismiss, markPending, show]
  );

  // Closing the tab during the Undo window: send everything now
  useEffect(() => {
    const flush = () => {
      for (const [key, entry] of pending.current) {
        clearTimeout(entry.timer);
        entry.commit({ keepalive: true }).catch(() => {});
        pending.current.delete(key);
      }
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  const value = useMemo(() => ({ show, dismiss, runWithUndo, pendingIds }), [show, dismiss, runWithUndo, pendingIds]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-0 top-20 z-[60] flex w-full flex-col items-end gap-space-sm px-margin sm:right-6 sm:w-auto sm:px-0"
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
