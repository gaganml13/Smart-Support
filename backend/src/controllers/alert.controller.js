const alertService = require('../services/alert.service');
const { alertScope } = require('../services/access.service');

// GET /api/alerts?status=&severity=&page=&limit=
async function list(req, res) {
  res.json(await alertService.listAlerts(req.query, await alertScope(req.user)));
}

// GET /api/alerts/:id
async function getOne(req, res) {
  res.json(await alertService.getAlert(req.params.id));
}

// PATCH /api/alerts/:id  { "status": "incident" }
async function update(req, res) {
  const { status } = req.body;
  res.json(await alertService.updateStatus(req.params.id, status, req.user._id));
}

// GET /api/alerts/:id/timeline?hours=24
async function timeline(req, res) {
  res.json(await alertService.getTimeline(req.params.id, req.query.hours));
}

// POST /api/alerts/:id/bulk-reply  { "body": "Hi {{name}}, ...", "resolve": true }
async function bulkReply(req, res) {
  res.json(await alertService.bulkReply(req.params.id, req.body || {}, req.user._id));
}

module.exports = { list, getOne, update, timeline, bulkReply };
