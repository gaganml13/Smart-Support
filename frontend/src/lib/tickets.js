// Display rules for tickets, shared by the inbox and the ticket view.
// Colours use theme tokens so both light (Modern Focus) and dark (Nocturne) work.

export const CATEGORIES = ['billing', 'technical', 'account', 'shipping', 'refund', 'feature_request', 'general'];

export const CATEGORY_LABELS = {
  billing: 'Billing',
  technical: 'Technical',
  account: 'Account & Access',
  shipping: 'Shipping & Delivery',
  refund: 'Refunds',
  feature_request: 'Feature Request',
  general: 'General',
};
export const CATEGORY_ICONS = {
  billing: 'credit_card',
  technical: 'build',
  account: 'manage_accounts',
  shipping: 'local_shipping',
  refund: 'currency_exchange',
  feature_request: 'lightbulb',
  general: 'help',
};
export const categoryLabel = (c) => CATEGORY_LABELS[c] || (c ? c.replace(/_/g, ' ') : 'Unclassified');

// P0-P3 naming from the designs
export const PRIORITY_META = {
  critical: {
    code: 'P0 · Crit',
    long: 'P0 · Critical',
    dot: 'bg-critical motion-safe:animate-ping',
    text: 'font-bold text-critical',
    bar: 'bg-critical',
    row: 'bg-critical-container/40 hover:bg-critical-container/70',
    pin: 'text-critical',
  },
  high: {
    code: 'P1 · High',
    long: 'P1 · High',
    dot: 'bg-warning',
    text: 'font-bold text-on-warning-container',
    bar: 'bg-warning',
    row: 'bg-warning-container/30 hover:bg-warning-container/60',
    pin: 'text-warning',
  },
  medium: { code: 'P2 · Norm', long: 'P2 · Normal', dot: 'bg-secondary', text: 'font-medium text-secondary' },
  low: { code: 'P3 · Low', long: 'P3 · Low', dot: 'bg-surface-container-highest', text: 'font-medium text-secondary' },
};
export const priorityMeta = (p) => PRIORITY_META[p] || PRIORITY_META.medium;

export const SENTIMENT_META = {
  negative: { emoji: '😟', label: 'Negative' },
  neutral: { emoji: '😐', label: 'Neutral' },
  positive: { emoji: '😊', label: 'Positive' },
};

const PILL = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-label-xs text-label-xs font-semibold';

/** Status badge for a ticket, e.g. "AI Draft Ready" for pending approval. */
export function statusBadge(t) {
  switch (t.status) {
    case 'pending_approval':
      return { label: 'AI Draft Ready', icon: 'auto_fix_high', className: `${PILL} bg-ai-container text-on-ai-container` };
    case 'escalated':
      return t.priority === 'critical'
        ? { label: 'Action Required', dot: 'bg-critical', className: `${PILL} bg-critical-container text-on-critical-container` }
        : { label: 'Escalated', dot: 'bg-warning', className: `${PILL} bg-warning-container text-on-warning-container` };
    case 'resolved':
      return { label: 'Resolved', dot: 'bg-success', className: `${PILL} bg-success-container text-on-success-container` };
    case 'auto_resolved':
      return { label: 'Auto-resolved', icon: 'auto_awesome', className: `${PILL} bg-success-container text-on-success-container` };
    default:
      return t.replyDraft
        ? { label: 'AI Draft Ready', icon: 'auto_fix_high', className: `${PILL} bg-ai-container text-on-ai-container` }
        : { label: 'Open', dot: 'bg-secondary', className: `${PILL} bg-surface-container-high text-on-surface-variant` };
  }
}

export const OPEN_STATUSES = ['new', 'pending_approval', 'escalated'];
export const CLOSED_STATUSES = ['resolved', 'auto_resolved'];
export const isClosed = (t) => CLOSED_STATUSES.includes(t?.status);

export const SOURCE_META = {
  email: { icon: 'mail', label: 'Email' },
  feedback: { icon: 'forum', label: 'Web form' },
};

// ---------------------------------------------------------------- time

const MIN = 60_000;

/** "now", "14m", "1h 45m", "3d" */
export function shortDuration(ms) {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}d` : `${Math.floor(d / 30)}mo`;
}

export function timeAgo(date, now = Date.now()) {
  if (!date) return '';
  const s = shortDuration(now - new Date(date).getTime());
  return s === 'now' ? 'just now' : `${s} ago`;
}

/**
 * SLA state for an open ticket.
 * level: 'breached' | 'risk' (< 1h) | 'watch' (< 4h) | 'ok' | 'closed' | 'none'
 */
export function slaState(t, now = Date.now()) {
  if (isClosed(t)) return { level: 'closed' };
  if (!t?.slaDueAt) return { level: 'none' };
  const left = new Date(t.slaDueAt).getTime() - now;
  if (left <= 0) return { level: 'breached', ms: left, label: `${shortDuration(-left)} overdue` };
  if (left < 60 * MIN) return { level: 'risk', ms: left, label: `${shortDuration(left)} left` };
  if (left < 4 * 60 * MIN) return { level: 'watch', ms: left, label: `${shortDuration(left)} left` };
  return { level: 'ok', ms: left, label: `${shortDuration(left)} left` };
}

const pad2 = (n) => String(n).padStart(2, '0');

/** Live countdown text: "11:42" under an hour, "2h 15m" above. */
export function formatCountdown(ms) {
  const abs = Math.abs(ms);
  if (abs < 60 * MIN) {
    const s = Math.floor(abs / 1000);
    return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  }
  const m = Math.floor(abs / MIN);
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${pad2(m % 60)}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function formatDateTime(date) {
  if (!date) return '';
  const d = new Date(date);
  const today = new Date();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `${time} today`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
}

export const initials = (name = '', fallback = '?') =>
  name
    .trim()
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || fallback;

export const displayName = (t) => t?.customerName || t?.customerEmail?.split('@')[0] || 'Customer';

/** 754 -> "12m 34s", 7500 -> "2h 05m", null -> "—" */
export function fmtDuration(sec) {
  if (sec == null) return '—';
  const s = Math.round(sec);
  if (s < 3600) return `${Math.floor(s / 60)}m ${pad2(s % 60)}s`;
  return `${Math.floor(s / 3600)}h ${pad2(Math.floor((s % 3600) / 60))}m`;
}

/** 0.416 -> "41.6%", null -> "—" */
export const fmtPercent = (x) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`);

/** Save a Blob as a file. */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
