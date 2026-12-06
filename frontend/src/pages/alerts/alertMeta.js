// Display rules for spike alerts (GET /alerts).

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'];

export const SEVERITY_META = {
  critical: {
    label: 'Critical severity',
    short: 'Critical',
    border: 'border-l-critical',
    badge: 'bg-critical-container text-on-critical-container',
    dot: 'bg-critical',
    color: 'rgb(var(--color-critical))',
  },
  high: {
    label: 'High severity',
    short: 'High',
    border: 'border-l-warning',
    badge: 'bg-warning-container text-on-warning-container',
    dot: 'bg-warning',
    color: 'rgb(var(--color-warning))',
  },
  medium: {
    label: 'Medium severity',
    short: 'Medium',
    border: 'border-l-primary-container',
    badge: 'bg-ai-container text-on-ai-container',
    dot: 'bg-primary-container',
    color: 'rgb(var(--color-primary-container))',
  },
  low: {
    label: 'Low severity',
    short: 'Low',
    border: 'border-l-outline',
    badge: 'bg-surface-container-high text-on-surface-variant',
    dot: 'bg-outline',
    color: 'rgb(var(--color-outline))',
  },
};
export const severityMeta = (s) => SEVERITY_META[s] || SEVERITY_META.medium;

export const isOpenAlert = (a) => a.status === 'active' || a.status === 'incident';

/** "ANOMALY-3F9A21": a short, stable reference for an alert. */
export const alertRef = (a) => `ANOMALY-${String(a._id).slice(-6).toUpperCase()}`;

/** Open alerts first by severity, incidents before plain spikes, then most recent activity. */
export function sortAlerts(list) {
  return [...list].sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
      (b.status === 'incident') - (a.status === 'incident') ||
      new Date(b.lastSeenAt) - new Date(a.lastSeenAt)
  );
}

const HOUR = 3_600_000;

/**
 * Ticket velocity from the alert's tickets: last 60 minutes vs the 60 before.
 * @returns {{current: number, previous: number, change: number|null}} change = fraction, null when there's no baseline
 */
export function velocity(tickets = [], now = Date.now()) {
  let current = 0;
  let previous = 0;
  for (const t of tickets) {
    const age = now - new Date(t.createdAt).getTime();
    if (age < HOUR) current += 1;
    else if (age < 2 * HOUR) previous += 1;
  }
  return { current, previous, change: previous ? (current - previous) / previous : null };
}

export const DEFAULT_BULK_REPLY = (keyword) =>
  `Hi {{name}},

Thanks for reaching out, and sorry for the trouble. We're aware of an issue affecting ${keyword || 'several customers'} and our team is working on a fix right now.

You don't need to do anything else: we'll follow up on this thread as soon as it's resolved.

Best regards,
The Support Team`;
