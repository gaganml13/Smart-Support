const reportService = require('../services/report.service');
const { nextRuns } = require('../jobs/reportGenerator');
const { reports: cfg, analytics } = require('../config/env');

// GET /api/reports?type=&page=&limit=
async function list(req, res) {
  const [result, recipients] = await Promise.all([reportService.listReports(req.query), reportService.managerEmails()]);
  res.json({ ...result, schedule: { enabled: cfg.enabled, timezone: analytics.timezone, next: nextRuns(), recipients } });
}

// GET /api/reports/:id/download
async function download(req, res, next) {
  const { file, filename } = await reportService.getPdf(req.params.id);
  res.download(file, filename, (err) => err && !res.headersSent && next(err));
}

// POST /api/reports/generate  { "type"?: "on_demand"|"weekly"|"monthly", "email"?: false }
async function generate(req, res) {
  const { type, email } = req.body || {};
  res.status(201).json(await reportService.generateReport({ type, email }));
}

module.exports = { list, download, generate };
