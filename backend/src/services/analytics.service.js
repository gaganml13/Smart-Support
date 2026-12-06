// Support analytics, computed with MongoDB aggregation pipelines.
// Every KPI describes the cohort of tickets *created* inside the window.
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { analytics: cfg } = require('../config/env');
const { buildInsights, recommendMeasures } = require('./insights');

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const MAX_DAYS = 366;
const KEYWORD_CANDIDATES = 60;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(value, name, endOfDay) {
  if (typeof value !== 'string' || !value) throw ApiError.badRequest(`${name} must be a date`);
  // A bare date means that whole day in server time
  const d = new Date(DATE_ONLY.test(value) ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}` : value);
  if (Number.isNaN(d.getTime())) throw ApiError.badRequest(`${name} is not a valid date`);
  return d;
}

function validTimezone(tz) {
  if (tz === undefined || tz === '') return cfg.timezone;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: String(tz) });
  } catch {
    throw ApiError.badRequest('tz must be an IANA time zone');
  }
  return String(tz);
}

/** Default window: the last 7 calendar days including today. */
function parseRange({ from, to, tz } = {}) {
  const end = to === undefined ? new Date() : parseDate(to, 'to', true);
  let start;
  if (from === undefined) {
    start = new Date(end);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else start = parseDate(from, 'from', false);
  if (start >= end) throw ApiError.badRequest('from must be before to');
  if (end - start > MAX_DAYS * DAY) throw ApiError.badRequest(`Range is limited to ${MAX_DAYS} days`);
  return { from: start, to: end, timezone: validTimezone(tz) };
}

const countIf = (cond) => ({ $sum: { $cond: [cond, 1, 0] } });
const has = (field) => ({ $ne: [{ $ifNull: [field, null] }, null] });
const secondsFromCreation = (field) => ({
  $cond: [has(field), { $divide: [{ $subtract: [field, '$createdAt'] }, 1000] }, null], // $avg skips null
});

const isAuto = { $eq: ['$status', 'auto_resolved'] };
const wasEscalated = {
  $or: [
    has('$escalatedAt'),
    { $eq: ['$status', 'escalated'] },
    { $eq: ['$automation.route', 'escalate'] },
    { $in: ['$automation.reviewAction', ['rejected', 'escalated']] },
  ],
};
const breached = (now) => ({
  $and: [has('$slaDueAt'), { $lt: ['$slaDueAt', { $ifNull: ['$resolvedAt', now] }] }],
});

const kpiGroup = (now) => ({
  _id: null,
  total: { $sum: 1 },
  autoResolved: countIf(isAuto),
  escalated: countIf(wasEscalated),
  slaBreaches: countIf(breached(now)),
  classified: countIf(has('$category')),
  corrected: countIf({ $and: [has('$category'), has('$agentCorrection.correctedCategory')] }),
  avgFirstResponseSec: { $avg: secondsFromCreation('$firstResponseAt') },
  avgResolutionSec: { $avg: secondsFromCreation('$resolvedAt') },
});

const ratio = (a, b) => (b ? a / b : null);
const round = (n) => (n == null ? null : Math.round(n));

function toKpis(row = {}) {
  const total = row.total || 0;
  const classified = row.classified || 0;
  const corrected = row.corrected || 0;
  return {
    totalTickets: total,
    autoResolved: row.autoResolved || 0,
    autoResolvedRate: ratio(row.autoResolved || 0, total),
    avgFirstResponseSec: round(row.avgFirstResponseSec),
    avgResolutionSec: round(row.avgResolutionSec),
    escalated: row.escalated || 0,
    escalationRate: ratio(row.escalated || 0, total),
    slaBreaches: row.slaBreaches || 0,
    classified,
    corrected,
    aiAccuracy: classified ? 1 - corrected / classified : null,
  };
}

const KPI_KEYS = [
  'totalTickets',
  'autoResolvedRate',
  'avgFirstResponseSec',
  'avgResolutionSec',
  'escalationRate',
  'slaBreaches',
  'aiAccuracy',
];

/** Relative change as a fraction (0.35 = up 35%); null when there is no baseline. */
const change = (current, previous) =>
  current == null || previous == null || previous === 0 ? null : (current - previous) / previous;

/** The 7 days ending at `to` against the 7 days before them. */
async function weekOverWeek(to, now) {
  const mid = new Date(to.getTime() - WEEK);
  const start = new Date(to.getTime() - 2 * WEEK);
  const [res] = await Ticket.aggregate([
    { $match: { createdAt: { $gt: start, $lte: to } } },
    { $addFields: { week: { $cond: [{ $gt: ['$createdAt', mid] }, 'current', 'previous'] } } },
    {
      $facet: {
        kpis: [{ $group: { ...kpiGroup(now), _id: '$week' } }],
        categories: [{ $group: { _id: { week: '$week', category: '$category' }, count: { $sum: 1 } } }],
      },
    },
  ]);
  const pick = (week) => toKpis(res.kpis.find((r) => r._id === week));
  const currentWeek = pick('current');
  const previousWeek = pick('previous');

  const cats = new Map();
  for (const { _id, count } of res.categories) {
    const key = _id.category || 'uncategorized';
    if (!cats.has(key)) cats.set(key, { category: key, current: 0, previous: 0 });
    cats.get(key)[_id.week] += count;
  }
  return {
    currentWeek,
    previousWeek,
    weekOverWeek: Object.fromEntries(KPI_KEYS.map((k) => [k, change(currentWeek[k], previousWeek[k])])),
    categoryWeekOverWeek: [...cats.values()]
      .map((c) => ({ ...c, change: change(c.current, c.previous) }))
      .sort((a, b) => b.current - a.current),
  };
}

/** Every calendar day (YYYY-MM-DD in `timezone`) touched by the window. */
function dayKeys(from, to, timezone) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const keys = new Set();
  for (let t = from.getTime(); t < to.getTime(); t += DAY / 2) keys.add(fmt.format(t));
  keys.add(fmt.format(to));
  return [...keys];
}

function toDaily(rows, from, to, timezone) {
  const days = new Map(
    dayKeys(from, to, timezone).map((date) => [date, { date, total: 0, autoResolved: 0, categories: {} }])
  );
  for (const { _id, count, autoResolved } of rows) {
    const day = days.get(_id.date);
    if (!day) continue;
    const category = _id.category || 'uncategorized';
    day.categories[category] = (day.categories[category] || 0) + count;
    day.total += count;
    day.autoResolved += autoResolved;
  }
  return [...days.values()];
}

const mostCommon = (values) => {
  const counts = new Map();
  for (const v of values) if (v) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] || 'general';
};

/**
 * Top 5 recurring issues from ML keywords. Keywords that mostly cover the same tickets
 * ("payment failed" / "card") count as one issue.
 */
function toTopIssues(rows, total) {
  const picked = [];
  const covered = new Set();
  for (const row of rows) {
    if (picked.length === 5) break;
    const ids = row.ids.map(String);
    if (ids.length < 2 || ids.filter((id) => covered.has(id)).length / ids.length > 0.5) continue;
    ids.forEach((id) => covered.add(id));
    picked.push({
      keyword: row._id,
      label: row.name.charAt(0).toUpperCase() + row.name.slice(1),
      category: mostCommon(row.categories),
      count: ids.length,
      share: total ? ids.length / total : 0,
      example: row.example,
    });
  }
  return { topIssues: picked, longTail: Math.max(0, total - covered.size) };
}

async function agentPerformance(from, to, now) {
  const [rows, users] = await Promise.all([
    Ticket.aggregate([
      { $match: { createdAt: { $gte: from, $lte: to } } },
      // credit goes to whoever reviewed/replied, else the assignee
      { $addFields: { agent: { $ifNull: ['$automation.reviewedBy', '$assignedTo'] } } },
      { $match: { agent: { $ne: null } } },
      {
        $group: {
          _id: '$agent',
          handled: { $sum: 1 },
          resolved: countIf({ $eq: ['$status', 'resolved'] }),
          escalated: countIf(wasEscalated),
          draftsUsed: countIf({ $in: ['$automation.reviewAction', ['approved', 'edited']] }),
          replies: countIf({ $in: ['$automation.reviewAction', ['approved', 'edited', 'manual_reply']] }),
          slaMet: countIf({ $and: [has('$resolvedAt'), { $lte: ['$resolvedAt', '$slaDueAt'] }] }),
          slaMissed: countIf(breached(now)),
          avgFirstResponseSec: { $avg: secondsFromCreation('$firstResponseAt') },
          avgResolutionSec: { $avg: secondsFromCreation('$resolvedAt') },
        },
      },
    ]),
    User.find().select('name roleId isActive').lean(),
  ]);
  const byId = new Map(rows.map((r) => [String(r._id), r]));
  return users
    .filter((u) => u.isActive || byId.has(String(u._id)))
    .map((u) => {
      const r = byId.get(String(u._id)) || {};
      return {
        id: String(u._id),
        name: u.name,
        role: u.roleId?.name || null,
        handled: r.handled || 0,
        resolved: r.resolved || 0,
        escalated: r.escalated || 0,
        draftUsage: ratio(r.draftsUsed || 0, r.replies || 0),
        avgFirstResponseSec: round(r.avgFirstResponseSec),
        avgResolutionSec: round(r.avgResolutionSec),
        slaAdherence: ratio(r.slaMet || 0, (r.slaMet || 0) + (r.slaMissed || 0)),
      };
    })
    .sort((a, b) => b.resolved - a.resolved || a.name.localeCompare(b.name));
}

/** @param {{from: Date, to: Date, timezone: string}} range  see parseRange */
async function computeAnalytics({ from, to, timezone }) {
  const now = new Date();
  const [[facets], weeks, agents] = await Promise.all([
    Ticket.aggregate([
      { $match: { createdAt: { $gte: from, $lte: to } } },
      {
        $facet: {
          kpis: [{ $group: kpiGroup(now) }],
          daily: [
            {
              $group: {
                _id: {
                  date: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone } },
                  category: '$category',
                },
                count: { $sum: 1 },
                autoResolved: countIf(isAuto),
              },
            },
          ],
          categories: [{ $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }],
          sources: [{ $group: { _id: '$source', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }],
          keywords: [
            { $unwind: '$keywordsHighlighted' },
            {
              $group: {
                _id: { $toLower: '$keywordsHighlighted' },
                name: { $first: '$keywordsHighlighted' }, // original casing ("SMS", "VAT")
                ids: { $addToSet: '$_id' },
                categories: { $push: '$category' },
                example: { $first: '$subject' },
              },
            },
            { $addFields: { size: { $size: '$ids' } } },
            { $sort: { size: -1, _id: 1 } },
            { $limit: KEYWORD_CANDIDATES },
          ],
        },
      },
    ]),
    weekOverWeek(to, now),
    agentPerformance(from, to, now),
  ]);

  const kpis = toKpis(facets.kpis[0]);
  const data = {
    from,
    to,
    timezone,
    generatedAt: now,
    kpis,
    ...weeks,
    categoryTotals: facets.categories.map((c) => ({ category: c._id || 'uncategorized', count: c.count })),
    daily: toDaily(facets.daily, from, to, timezone),
    ...toTopIssues(facets.keywords, kpis.totalTickets),
    sources: facets.sources.map((s) => ({ key: s._id, count: s.count })),
    agents,
  };
  data.insights = buildInsights(data);
  data.measures = recommendMeasures(data);
  return data;
}

module.exports = { parseRange, computeAnalytics };
