const ticketService = require('../services/ticket.service');

// GET /api/tickets?status=&category=&priority=&source=&from=&to=&search=&assigned=me|none&sort=&page=&limit=
async function list(req, res) {
  res.json(await ticketService.listTickets(req.query, req.user));
}

// GET /api/tickets/queue-counts?<same filters>  -> { all, mine, unassigned, critical }
async function queueCounts(req, res) {
  res.json(await ticketService.getQueueCounts(req.query, req.user));
}

// GET /api/tickets/summary
async function summary(req, res) {
  res.json(await ticketService.getSummary(req.user));
}

// GET /api/tickets/sla-risk
async function slaRisk(req, res) {
  const items = await ticketService.getSlaRisk(req.user);
  res.json({ items, count: items.length });
}

// GET /api/tickets/:id
async function getOne(req, res) {
  res.json(await ticketService.getTicketWithCustomer(req.params.id));
}

// PATCH /api/tickets/:id
async function update(req, res) {
  res.json(await ticketService.updateTicket(req.params.id, req.body, req.user));
}

// POST /api/tickets/:id/correct-category  { "category": "billing" }
async function correctCategory(req, res) {
  const { category } = req.body;
  res.json(await ticketService.correctCategory(req.params.id, category, req.user._id));
}

// POST /api/tickets/:id/approve  { "body": "optional edited reply" }
async function approve(req, res) {
  res.json(await ticketService.approveDraft(req.params.id, req.body || {}, req.user._id));
}

// POST /api/tickets/:id/reject  { "reason": "optional" }
async function reject(req, res) {
  res.json(await ticketService.rejectDraft(req.params.id, req.body || {}, req.user._id));
}

// POST /api/tickets/:id/escalate  { "reason": "optional" }
async function escalate(req, res) {
  res.json(await ticketService.escalate(req.params.id, req.body || {}, req.user._id));
}

// POST /api/tickets/:id/reply  { "body": "...", "resolve": true }
async function reply(req, res) {
  res.json(await ticketService.manualReply(req.params.id, req.body || {}, req.user._id));
}

module.exports = { list, queueCounts, summary, slaRisk, getOne, update, correctCategory, approve, reject, escalate, reply };
