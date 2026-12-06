// Display config for GET /analytics, and the shaping the charts need.
import { categoryLabel } from '../../lib/tickets';

export const RANGES = [
  { value: 'week', label: 'Last 7 days', days: 7, bucket: 1 },
  { value: 'month', label: 'Last 30 days', days: 30, bucket: 1 },
  { value: 'quarter', label: 'Last 13 weeks', days: 91, bucket: 7 },
];

// Four fixed categories + everything else, so a colour always means the same category
export const TREND_SERIES = [
  { key: 'billing', label: 'Billing', color: 'chart-1' },
  { key: 'technical', label: 'Technical', color: 'chart-2' },
  { key: 'account', label: 'Account & Access', color: 'chart-3' },
  { key: 'refund', label: 'Refunds', color: 'chart-4' },
  { key: 'other', label: 'Other', color: 'chart-other' },
];

// Role names are workspace data (custom roles exist), so the filter lists the roles present
export const roleFilters = (agents) => [
  { value: 'all', label: 'All roles' },
  ...[...new Set(agents.map((a) => a.role).filter(Boolean))].sort().map((r) => ({ value: r, label: r })),
];

export const issueCategory = (c) => categoryLabel(c === 'uncategorized' ? null : c);

export function rangeParams(range) {
  const from = new Date();
  from.setDate(from.getDate() - (range.days - 1));
  from.setHours(0, 0, 0, 0);
  return { from: from.toISOString(), to: new Date().toISOString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
}

const dayLabel = (date, opts) => new Date(`${date}T12:00:00`).toLocaleDateString([], opts);

/** API daily rows -> chart rows, merged into `bucket`-day groups. */
export function toTrend(daily, { days, bucket }) {
  const rows = [];
  // align buckets to the newest day
  for (let end = daily.length; end > 0; end -= bucket) {
    const chunk = daily.slice(Math.max(0, end - bucket), end);
    const first = chunk[0].date;
    const row = {
      label:
        bucket > 1
          ? `Wk ${dayLabel(first, { month: 'short', day: 'numeric' })}`
          : dayLabel(first, days <= 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' }),
      ...Object.fromEntries(TREND_SERIES.map((s) => [s.key, 0])),
    };
    for (const d of chunk) {
      for (const [category, n] of Object.entries(d.categories)) {
        row[TREND_SERIES.some((s) => s.key === category) ? category : 'other'] += n;
      }
    }
    rows.unshift(row);
  }
  return rows;
}
