const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const { escapeRegex } = require('../utils/validators');
const {
  SOURCES,
  PRIORITIES,
  TICKET_STATUSES,
  CATEGORIES,
  SENTIMENTS,
  CLOSED_STATUSES,
} = require('../utils/constants');

const MAX_LIMIT = 100;

// Accepts "a" or "a,b" and validates each value against an enum
function enumFilter(value, allowed, name) {
  if (!value) return undefined;
  const values = String(value).split(',').map((v) => v.trim()).filter(Boolean);
  const bad = values.filter((v) => !allowed.includes(v));
  if (bad.length) throw ApiError.badRequest(`Invalid ${name}: ${bad.join(', ')}`);
  return values.length === 1 ? values[0] : { $in: values };
}

function parseDate(value, name) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw ApiError.badRequest(`Invalid ${name} date`);
  return d;
}

function buildTicketFilter(q) {
  const filter = {};

  const status = enumFilter(q.status, TICKET_STATUSES, 'status');
  const category = enumFilter(q.category, CATEGORIES, 'category');
  const priority = enumFilter(q.priority, PRIORITIES, 'priority');
  const source = enumFilter(q.source, SOURCES, 'source');
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (priority) filter.priority = priority;
  if (source) filter.source = source;

  // Date range on createdAt; a date-only "to" includes the whole day
  if (q.from || q.to) {
    filter.createdAt = {};
    if (q.from) filter.createdAt.$gte = parseDate(q.from, 'from');
    if (q.to) {
      const to = parseDate(q.to, 'to');
      if (/^\d{4}-\d{2}-\d{2}$/.test(q.to)) to.setUTCHours(23, 59, 59, 999);
      filter.createdAt.$lte = to;
    }
  }

  if (q.search && String(q.search).trim()) {
    const re = new RegExp(escapeRegex(String(q.search).trim().slice(0, 100)), 'i');
    filter.$or = [
      { ticketNumber: re },
      { subject: re },
      { body: re },
      { customerName: re },
      { customerEmail: re },
    ];
  }

  return filter;
}

async function listTickets(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(query.limit, 10) || 20));
  const filter = buildTicketFilter(query);

  const [items, total] = await Promise.all([
    Ticket.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-conversation -body')
      .populate('assignedTo', 'name email role')
      .lean(),
    Ticket.countDocuments(filter),
  ]);

  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

async function getTicket(id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest('Invalid ticket id');
  const ticket = await Ticket.findById(id)
    .populate('assignedTo', 'name email role')
    .populate('agentCorrection.correctedBy', 'name email')
    .populate('similarTicketIds', 'ticketNumber subject status category createdAt');
  if (!ticket) throw ApiError.notFound('Ticket not found');
  return ticket;
}

// Fields agents may change via PATCH
const UPDATABLE = [
  'status',
  'priority',
  'category',
  'sentiment',
  'language',
  'replyDraft',
  'replySent',
  'assignedTo',
  'keywordsHighlighted',
];

async function updateTicket(id, body) {
  const unknown = Object.keys(body).filter((k) => !UPDATABLE.includes(k));
  if (unknown.length) throw ApiError.badRequest(`Fields not updatable: ${unknown.join(', ')}`);
  if (body.sentiment && !SENTIMENTS.includes(body.sentiment)) {
    throw ApiError.badRequest('Invalid sentiment');
  }

  const ticket = await getTicket(id);
  ticket.set(body); // save() runs validators and the SLA/lifecycle hooks
  await ticket.save();
  return getTicket(id);
}

async function correctCategory(id, correctedCategory, userId) {
  if (!CATEGORIES.includes(correctedCategory)) {
    throw ApiError.badRequest(`category must be one of: ${CATEGORIES.join(', ')}`);
  }
  const ticket = await getTicket(id);
  if (ticket.category === correctedCategory) {
    throw ApiError.badRequest('Ticket already has that category');
  }

  // Keep the very first (model-assigned) category if corrected more than once
  const originalCategory = ticket.agentCorrection?.originalCategory ?? ticket.category ?? null;

  ticket.agentCorrection = {
    originalCategory,
    correctedCategory,
    correctedBy: userId,
    correctedAt: new Date(),
  };
  ticket.category = correctedCategory;
  await ticket.save();
  return getTicket(id);
}

async function getSummary() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [byStatus, resolvedToday] = await Promise.all([
    Ticket.aggregate([
      { $match: { status: { $in: ['new', 'pending_approval', 'escalated'] } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Ticket.countDocuments({ status: { $in: CLOSED_STATUSES }, resolvedAt: { $gte: startOfDay } }),
  ]);

  const counts = Object.fromEntries(byStatus.map((s) => [s._id, s.count]));
  return {
    new: counts.new || 0,
    pending_approval: counts.pending_approval || 0,
    escalated: counts.escalated || 0,
    resolvedToday,
  };
}

// Open tickets due within the next hour or already overdue
async function getSlaRisk() {
  const now = new Date();
  const inOneHour = new Date(now.getTime() + 60 * 60 * 1000);

  const tickets = await Ticket.find({
    status: { $nin: CLOSED_STATUSES },
    slaDueAt: { $lte: inOneHour },
  })
    .sort({ slaDueAt: 1 })
    .select('-conversation -body')
    .populate('assignedTo', 'name email role')
    .lean();

  return tickets.map((t) => {
    const minutesRemaining = Math.round((new Date(t.slaDueAt) - now) / 60000);
    return { ...t, minutesRemaining, overdue: minutesRemaining < 0 };
  });
}

async function createFeedbackTicket({ name, email, subject, message }) {
  const ticket = new Ticket({
    source: 'feedback',
    customerName: name,
    customerEmail: email,
    subject,
    body: message,
    conversation: [{ from: 'customer', body: message }],
  });
  await ticket.save();
  return ticket;
}

module.exports = {
  listTickets,
  getTicket,
  updateTicket,
  correctCategory,
  getSummary,
  getSlaRisk,
  createFeedbackTicket,
};
