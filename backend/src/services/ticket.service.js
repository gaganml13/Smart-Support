const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const { escapeRegex } = require('../utils/validators');
const { sendReply } = require('./emailSender');
const { enqueue, notifyEscalation } = require('./pipeline');
const access = require('./access.service');
const routing = require('./routing.service');
const Team = require('../models/Team');
const User = require('../models/User');
const { firstName } = require('./knowledgeBase');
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

  if (q.team) filter.team = new mongoose.Types.ObjectId(String(q.team));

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

// Queue tabs: assigned=me (current user) | none (unassigned)
function assignedFilter(value, userId) {
  if (!value) return {};
  if (value === 'me') {
    if (!userId) throw ApiError.badRequest('assigned=me needs a signed-in user');
    return { assignedTo: new mongoose.Types.ObjectId(String(userId)) };
  }
  if (value === 'none') return { assignedTo: null };
  throw ApiError.badRequest('assigned must be "me" or "none"');
}

const PRIORITY_RANK = { $indexOfArray: [['critical', 'high', 'medium', 'low'], '$priority'] };

// sort=priority (AI priority, then SLA due) | sla | newest (default) | oldest
const SORTS = {
  priority: { priorityRank: 1, slaDueAt: 1, createdAt: -1 },
  sla: { slaDueAt: 1, createdAt: -1 },
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
};

const PREVIEW_CHARS = 180;

// Who sees what: the user's scope (their teams' tickets, or everything) is combined with the filters
async function listTickets(query, user) {
  const userId = user._id;
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(query.limit, 10) || 20));
  const sort = SORTS[query.sort || 'newest'];
  if (!sort) throw ApiError.badRequest(`sort must be one of: ${Object.keys(SORTS).join(', ')}`);
  const filter = { $and: [buildTicketFilter(query), assignedFilter(query.assigned, userId), await access.ticketScope(user)] };

  const [items, total] = await Promise.all([
    Ticket.aggregate([
      { $match: filter },
      { $addFields: { priorityRank: PRIORITY_RANK, preview: { $substrCP: ['$body', 0, PREVIEW_CHARS] } } },
      { $sort: sort },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: { conversation: 0, body: 0, priorityRank: 0, __v: 0 } },
      {
        $lookup: {
          from: 'users',
          localField: 'assignedTo',
          foreignField: '_id',
          as: 'assignedTo',
          pipeline: [{ $project: { name: 1, email: 1, avatarUrl: 1 } }],
        },
      },
      { $set: { assignedTo: { $first: '$assignedTo' } } },
      {
        $lookup: {
          from: 'teams',
          localField: 'team',
          foreignField: '_id',
          as: 'team',
          pipeline: [{ $project: { name: 1 } }],
        },
      },
      { $set: { team: { $first: '$team' } } },
    ]),
    Ticket.countDocuments(filter),
  ]);

  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

// Counts for the inbox tabs, under the same filters as the list
async function getQueueCounts(query, user) {
  const userId = user._id;
  const base = { $and: [buildTicketFilter(query), await access.ticketScope(user)] };
  const [all, mine, unassigned, critical] = await Promise.all([
    Ticket.countDocuments(base),
    Ticket.countDocuments({ $and: [base, assignedFilter('me', userId)] }),
    Ticket.countDocuments({ $and: [base, { assignedTo: null }] }),
    Ticket.countDocuments({ $and: [base, { priority: 'critical' }] }),
  ]);
  return { all, mine, unassigned, critical };
}

// Ticket + how often this customer has written in (for the customer card)
async function getTicketWithCustomer(id) {
  const ticket = await getTicket(id);
  const [ticketCount, first] = await Promise.all([
    Ticket.countDocuments({ customerEmail: ticket.customerEmail }),
    Ticket.findOne({ customerEmail: ticket.customerEmail }).sort({ createdAt: 1 }).select('createdAt').lean(),
  ]);
  return { ...ticket.toJSON(), customer: { ticketCount, firstSeenAt: first?.createdAt } };
}

async function getTicket(id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest('Invalid ticket id');
  const ticket = await Ticket.findById(id)
    .populate('assignedTo', 'name email avatarUrl')
    .populate('team', 'name')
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
  'team',
  'keywordsHighlighted',
];

const sameId = (a, b) => String(a?._id || a || '') === String(b?._id || b || '');

// Taking a ticket yourself needs tickets.reply; handing it to someone else (or changing its team) needs tickets.assign
function checkAssignRights(user, ticket, body) {
  const canAssign = user.can('tickets.assign');
  if ('team' in body && !canAssign) throw ApiError.forbidden('You can’t change a ticket’s team');
  if (!('assignedTo' in body) || canAssign) return;
  const target = body.assignedTo;
  const ok = target === null ? sameId(ticket.assignedTo, user._id) : sameId(target, user._id);
  if (!ok) throw ApiError.forbidden('You can only assign tickets to yourself');
}

// "Assigned to Priya (Billing) by Sam" / "Unassigned by Sam" in the ticket timeline
async function recordAssignmentChange(ticket, user, target) {
  if (!target) return routing.recordAssignment(ticket, `Unassigned by ${firstName(user.name) || user.name}`);
  const [assignee, team] = await Promise.all([User.findById(target).select('name'), ticket.team ? Team.findById(ticket.team).select('name') : null]);
  const who = assignee ? firstName(assignee.name) || assignee.name : 'someone';
  routing.recordAssignment(ticket, `Assigned to ${who}${team ? ` (${team.name})` : ''} by ${firstName(user.name) || user.name}`);
}

async function updateTicket(id, body, user) {
  const unknown = Object.keys(body).filter((k) => !UPDATABLE.includes(k));
  if (unknown.length) throw ApiError.badRequest(`Fields not updatable: ${unknown.join(', ')}`);
  if (body.sentiment && !SENTIMENTS.includes(body.sentiment)) {
    throw ApiError.badRequest('Invalid sentiment');
  }

  if (Object.keys(body).some((k) => !['assignedTo', 'team'].includes(k)) && !user.can('tickets.reply')) throw ApiError.forbidden();
  const ticket = await getTicket(id);
  checkAssignRights(user, ticket, body);
  if (body.assignedTo) {
    const target = await User.findById(body.assignedTo).select('isActive');
    if (!target?.isActive) throw ApiError.badRequest('assignedTo must be an active user');
  }
  if (body.team && !(await Team.exists({ _id: body.team }))) throw ApiError.badRequest('Unknown team');

  const reassigned = 'assignedTo' in body && !sameId(body.assignedTo, ticket.assignedTo);
  const rest = { ...body };
  delete rest.assignedTo; // set below so the history entry matches
  ticket.set(rest);
  if ('assignedTo' in body) ticket.assignedTo = body.assignedTo;
  if (reassigned) await recordAssignmentChange(ticket, user, body.assignedTo);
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

async function getSummary(user) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const scope = await access.ticketScope(user);

  const [byStatus, resolvedToday] = await Promise.all([
    Ticket.aggregate([
      { $match: { $and: [{ status: { $in: ['new', 'pending_approval', 'escalated'] } }, scope] } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Ticket.countDocuments({ $and: [{ status: { $in: CLOSED_STATUSES }, resolvedAt: { $gte: startOfDay } }, scope] }),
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
async function getSlaRisk(user) {
  const now = new Date();
  const scope = await access.ticketScope(user);
  const inOneHour = new Date(now.getTime() + 60 * 60 * 1000);

  const tickets = await Ticket.find({
    $and: [{ status: { $nin: CLOSED_STATUSES }, slaDueAt: { $lte: inOneHour } }, scope],
  })
    .sort({ slaDueAt: 1 })
    .select('-conversation -body')
    .populate('assignedTo', 'name email avatarUrl')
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
    automation: { state: 'queued' },
  });
  await ticket.save();
  enqueue(ticket._id); // classify, draft and route in the background
  return ticket;
}

// ---------------------------------------------------------------- reply actions

const MAX_REPLY = 20000;

// Unpopulated document (sendReply saves it) that is still open
async function openTicket(id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest('Invalid ticket id');
  const ticket = await Ticket.findById(id);
  if (!ticket) throw ApiError.notFound('Ticket not found');
  if (CLOSED_STATUSES.includes(ticket.status)) throw ApiError.conflict(`Ticket is already ${ticket.status}`);
  if (ticket.automation?.state === 'queued' || ticket.automation?.state === 'running') {
    throw ApiError.conflict('Ticket is still being processed; try again in a moment');
  }
  return ticket;
}

// undefined/null = not given; otherwise must be a non-empty string
function optionalText(value, name) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !value.trim()) throw ApiError.badRequest(`${name} must be a non-empty string`);
  if (value.length > MAX_REPLY) throw ApiError.badRequest(`${name} is too long (max ${MAX_REPLY} chars)`);
  return value.trim();
}

function recordReview(ticket, action, userId) {
  if (!ticket.automation) ticket.automation = {};
  ticket.automation.reviewAction = action;
  ticket.automation.reviewedBy = userId;
  ticket.automation.reviewedAt = new Date();
}

// Send to the customer; turn mail failures into clear API errors
async function deliver(ticket, text) {
  try {
    await sendReply(ticket, text, { sentBy: 'agent' });
  } catch (err) {
    // sendReply only records the message after SMTP accepted it: if it's there, the save failed
    const sent = ticket.replySent === text && ticket.conversation.at(-1)?.from === 'agent';
    if (sent) throw err;
    if (/not configured/i.test(err.message)) throw new ApiError(503, err.message);
    throw new ApiError(502, `Email could not be sent: ${err.message}`);
  }
}

// POST /tickets/:id/approve  { body?: "edited reply" } -> send the draft (or the edit), resolve
async function approveDraft(id, { body } = {}, userId) {
  const ticket = await openTicket(id);
  const edited = optionalText(body, 'body');
  const text = edited ?? ticket.replyDraft?.trim();
  if (!text) throw ApiError.badRequest('Ticket has no reply draft; send a body or use /reply');

  const changed = edited !== undefined && edited !== ticket.replyDraft?.trim();
  recordReview(ticket, changed ? 'edited' : 'approved', userId);
  ticket.status = 'resolved';
  await deliver(ticket, text); // saves status + review together with the reply
  return getTicket(id);
}

async function escalateTicket(id, reason, userId, { action, label }) {
  const ticket = await openTicket(id);
  const note = optionalText(reason, 'reason');

  recordReview(ticket, action, userId);
  ticket.automation.reason = note ? `${label}: ${note}` : label;
  ticket.status = 'escalated';
  await routing.autoAssign(ticket); // nobody on it yet: give it to the team member with the fewest open tickets
  await ticket.save();
  await notifyEscalation(ticket, ticket.automation.reason);
  return getTicket(id);
}

// POST /tickets/:id/reject  { reason?: "..." } -> AI draft rejected; escalate and notify the team
const rejectDraft = (id, { reason } = {}, userId) =>
  escalateTicket(id, reason, userId, { action: 'rejected', label: 'Draft rejected by agent' });

// POST /tickets/:id/escalate  { reason?: "..." } -> agent hands off to tier 2 / the team
const escalate = (id, { reason } = {}, userId) =>
  escalateTicket(id, reason, userId, { action: 'escalated', label: 'Escalated by agent' });

// POST /tickets/:id/reply  { body: "...", resolve?: true } -> agent-written reply
async function manualReply(id, { body, resolve = true } = {}, userId) {
  const text = optionalText(body, 'body');
  if (!text) throw ApiError.badRequest('body is required');
  if (typeof resolve !== 'boolean') throw ApiError.badRequest('resolve must be true or false');

  const ticket = await openTicket(id);
  recordReview(ticket, 'manual_reply', userId);
  if (resolve) ticket.status = 'resolved';
  await deliver(ticket, text);
  return getTicket(id);
}

module.exports = {
  listTickets,
  getTicket,
  updateTicket,
  correctCategory,
  getSummary,
  getSlaRisk,
  createFeedbackTicket,
  approveDraft,
  rejectDraft,
  escalate,
  manualReply,
  getQueueCounts,
  getTicketWithCustomer,
  // shared with alert bulk replies
  recordReview,
  deliver,
  optionalText,
};
