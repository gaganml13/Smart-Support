const mongoose = require('mongoose');
const Alert = require('../models/Alert');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const { ALERT_STATUSES, ALERT_SEVERITIES, CLOSED_STATUSES } = require('../utils/constants');
const { firstName } = require('./knowledgeBase');
const { recordReview, deliver, optionalText } = require('./ticket.service');
const log = require('../utils/logger')('alerts');

const MAX_LIMIT = 100;
const HOUR = 60 * 60 * 1000;

function validId(id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest('Invalid alert id');
}

async function findAlert(id) {
  validId(id);
  const alert = await Alert.findById(id);
  if (!alert) throw ApiError.notFound('Alert not found');
  return alert;
}

// GET /alerts?status=active,incident&severity=&page=&limit=
async function listAlerts(q, scope = {}) {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(q.limit, 10) || 20));
  const filter = { ...scope };
  if (q.status) {
    const statuses = String(q.status).split(',').map((s) => s.trim()).filter(Boolean);
    const bad = statuses.filter((s) => !ALERT_STATUSES.includes(s));
    if (bad.length) throw ApiError.badRequest(`Invalid status: ${bad.join(', ')}`);
    filter.status = { $in: statuses };
  }
  if (q.severity) {
    if (!ALERT_SEVERITIES.includes(q.severity)) throw ApiError.badRequest('Invalid severity');
    filter.severity = q.severity;
  }

  const [items, total] = await Promise.all([
    Alert.find(filter).sort({ lastSeenAt: -1 }).skip((page - 1) * limit).limit(limit).select('-ticketIds').populate('team', 'name').lean(),
    Alert.countDocuments(filter),
  ]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

// GET /alerts/:id  (with the linked tickets, newest first)
async function getAlert(id) {
  validId(id);
  const alert = await Alert.findById(id)
    .populate({
      path: 'ticketIds',
      select: 'ticketNumber subject customerName customerEmail source status priority category createdAt',
      options: { sort: { createdAt: -1 } },
    })
    .populate('statusChangedBy', 'name email')
    .populate('team', 'name')
    .lean();
  if (!alert) throw ApiError.notFound('Alert not found');
  const { ticketIds, ...rest } = alert;
  return { ...rest, tickets: ticketIds };
}

// PATCH /alerts/:id  { status }
async function updateStatus(id, status, userId) {
  if (!ALERT_STATUSES.includes(status)) {
    throw ApiError.badRequest(`status must be one of: ${ALERT_STATUSES.join(', ')}`);
  }
  const alert = await findAlert(id);
  alert.status = status;
  alert.statusChangedBy = userId;
  alert.statusChangedAt = new Date();
  await alert.save();
  return getAlert(id);
}

/**
 * GET /alerts/:id/timeline?hours=24
 * Tickets in the alert per hour (UTC hour buckets, oldest first, zero-filled), for a sparkline.
 */
async function getTimeline(id, hoursParam) {
  const hours = Math.min(168, Math.max(1, parseInt(hoursParam, 10) || 24));
  const alert = await findAlert(id);

  const end = new Date(Math.floor(Date.now() / HOUR) * HOUR + HOUR); // end of the current hour
  const start = new Date(end.getTime() - hours * HOUR);
  const tickets = await Ticket.find({ _id: { $in: alert.ticketIds }, createdAt: { $gte: start, $lt: end } })
    .select('createdAt')
    .lean();

  const buckets = Array.from({ length: hours }, (_, i) => ({ hour: new Date(start.getTime() + i * HOUR), count: 0 }));
  for (const t of tickets) {
    const i = Math.floor((t.createdAt.getTime() - start.getTime()) / HOUR);
    if (buckets[i]) buckets[i].count += 1;
  }
  return { alertId: alert._id, hours, buckets, total: tickets.length };
}

/**
 * POST /alerts/:id/bulk-reply  { body, resolve = true }
 * Sends the same reply to every open ticket in the alert. "{{name}}" in the body becomes the
 * customer's first name ("there" if unknown). Tickets are sent one by one; one failure
 * doesn't stop the rest.
 */
async function bulkReply(id, { body, resolve = true } = {}, userId) {
  const text = optionalText(body, 'body');
  if (!text) throw ApiError.badRequest('body is required');
  if (typeof resolve !== 'boolean') throw ApiError.badRequest('resolve must be true or false');

  const alert = await findAlert(id);
  const tickets = await Ticket.find({ _id: { $in: alert.ticketIds } }).sort({ createdAt: 1 });

  const result = { total: tickets.length, sent: [], skipped: [], failed: [] };
  for (const ticket of tickets) {
    const ref = { id: ticket._id, ticketNumber: ticket.ticketNumber };
    if (CLOSED_STATUSES.includes(ticket.status)) {
      result.skipped.push({ ...ref, reason: `already ${ticket.status}` });
      continue;
    }
    if (['queued', 'running'].includes(ticket.automation?.state)) {
      result.skipped.push({ ...ref, reason: 'still being processed' });
      continue;
    }

    const personal = text.replace(/\{\{\s*name\s*\}\}/gi, firstName(ticket.customerName) || 'there');
    recordReview(ticket, 'manual_reply', userId);
    if (resolve) ticket.status = 'resolved';
    try {
      await deliver(ticket, personal);
      result.sent.push(ref);
    } catch (err) {
      // Mail not configured at all: every ticket would fail the same way, so stop here
      if (err.status === 503 && !result.sent.length) throw err;
      result.failed.push({ ...ref, error: err.message });
    }
  }

  log.info('Bulk reply finished', {
    alert: String(alert._id),
    sent: result.sent.length,
    skipped: result.skipped.length,
    failed: result.failed.length,
  });
  return result;
}

module.exports = { listAlerts, getAlert, updateStatus, getTimeline, bulkReply };
