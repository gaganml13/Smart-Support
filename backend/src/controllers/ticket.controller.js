const ApiError = require('../utils/ApiError');
const ticketService = require('../services/ticket.service');

// GET /api/tickets?status=&category=&priority=&source=&from=&to=&search=&page=&limit=
async function list(req, res) {
  res.json(await ticketService.listTickets(req.query));
}

// GET /api/tickets/summary
async function summary(_req, res) {
  res.json(await ticketService.getSummary());
}

// GET /api/tickets/sla-risk
async function slaRisk(_req, res) {
  const items = await ticketService.getSlaRisk();
  res.json({ items, count: items.length });
}

// GET /api/tickets/:id
async function getOne(req, res) {
  res.json(await ticketService.getTicket(req.params.id));
}

// PATCH /api/tickets/:id
async function update(req, res) {
  if (!req.body || !Object.keys(req.body).length) throw ApiError.badRequest('No fields to update');
  res.json(await ticketService.updateTicket(req.params.id, req.body));
}

// POST /api/tickets/:id/correct-category  { "category": "billing" }
async function correctCategory(req, res) {
  const { category } = req.body || {};
  if (!category) throw ApiError.badRequest('category is required');
  res.json(await ticketService.correctCategory(req.params.id, category, req.user._id));
}

module.exports = { list, summary, slaRisk, getOne, update, correctCategory };
