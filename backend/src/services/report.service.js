// Report records: generate (analytics -> PDF -> Report), email to managers, list, download.
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Report = require('../models/Report');
const { managerEmails } = require('./routing.service');
const ApiError = require('../utils/ApiError');
const { reports: cfg, analytics } = require('../config/env');
const { REPORT_TYPES } = require('../utils/constants');
const { escapeHtml } = require('../utils/emailTemplate');
const { computeAnalytics } = require('./analytics.service');
const { buildPdf } = require('./reportPdf');
const { sendInternal } = require('./emailSender');
const log = require('../utils/logger')('reports');

const TITLES = { weekly: 'Weekly Support Report', monthly: 'Monthly Support Report', on_demand: 'On-Demand Support Report' };

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Window a report covers: the previous Mon-Sun week, the previous month, or the last 7 days. */
function periodFor(type, now = new Date()) {
  if (type === 'weekly') {
    const monday = startOfDay(now);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const from = new Date(monday);
    from.setDate(from.getDate() - 7);
    return { from, to: new Date(monday.getTime() - 1) };
  }
  if (type === 'monthly') {
    return {
      from: new Date(now.getFullYear(), now.getMonth() - 1, 1),
      to: new Date(new Date(now.getFullYear(), now.getMonth(), 1).getTime() - 1),
    };
  }
  const from = startOfDay(now);
  from.setDate(from.getDate() - 6);
  return { from, to: now };
}

const day = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const fileName = (r) => `supportiq-${r.type}-${r.periodStart.toLocaleDateString('en-CA')}.pdf`; // local date

function present(r) {
  const { pdfPath, ...rest } = r.toObject ? r.toObject() : r;
  return { ...rest, title: TITLES[rest.type], hasPdf: Boolean(pdfPath) };
}


async function emailReport(report, file) {
  const to = await managerEmails();
  if (!to.length) {
    report.emailError = 'No active managers to email';
    return report.save();
  }
  const period = `${day(report.periodStart)} - ${day(report.periodEnd)}`;
  const items = report.insights.slice(0, 5).map((t) => `<li>${escapeHtml(t)}</li>`).join('');
  try {
    await sendInternal(to, `${TITLES[report.type]}: ${period}`, `<p>Your SupportIQ report for ${period} is attached.</p><ul>${items}</ul>`, {
      attachments: [{ filename: fileName(report), path: file, contentType: 'application/pdf' }],
    });
    report.emailedTo = to;
    report.emailedAt = new Date();
  } catch (err) {
    report.emailError = err.message; // the report itself is saved and downloadable
  }
  return report.save();
}

/**
 * Build the PDF, save the Report (regenerating a period replaces it) and optionally email managers.
 * @param {{type?: string, email?: boolean, now?: Date}} [opts]
 */
async function generateReport({ type = 'on_demand', email = false, now = new Date() } = {}) {
  if (!REPORT_TYPES.includes(type)) throw ApiError.badRequest(`type must be one of: ${REPORT_TYPES.join(', ')}`);
  if (typeof email !== 'boolean') throw ApiError.badRequest('email must be true or false');
  const { from, to } = periodFor(type, now);
  const data = await computeAnalytics({ from, to, timezone: analytics.timezone });

  fs.mkdirSync(cfg.dir, { recursive: true });
  const name = `${type}-${from.toISOString().slice(0, 10)}-${Date.now()}.pdf`;
  const file = path.join(cfg.dir, name);
  await buildPdf(data, { title: TITLES[type], period: `${day(from)} - ${day(to)}` }, file);

  const { agents, insights, ...metrics } = data;
  const key = { type, periodStart: from };
  const previous = await Report.findOne(key).select('pdfPath').lean();
  const report = await Report.findOneAndUpdate(
    key,
    {
      $set: {
        periodEnd: to,
        metrics: { ...metrics, insightDetails: insights },
        insights: insights.map((i) => i.text),
        pdfPath: name,
        emailedTo: [],
      },
      $unset: { emailedAt: 1, emailError: 1 },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  if (previous?.pdfPath) fs.rm(path.join(cfg.dir, previous.pdfPath), { force: true }, () => {});

  if (email) await emailReport(report, file);
  log.info('Report generated', { id: String(report._id), type, emailed: report.emailedTo.length });
  return present(report);
}

async function listReports(q) {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 20));
  const filter = {};
  if (q.type) {
    if (!REPORT_TYPES.includes(q.type)) throw ApiError.badRequest('Invalid report type');
    filter.type = q.type;
  }
  const [items, total, grouped] = await Promise.all([
    Report.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Report.countDocuments(filter),
    Report.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
  ]);
  const counts = Object.fromEntries(grouped.map((g) => [g._id, g.count]));
  return { items: items.map(present), page, limit, total, totalPages: Math.ceil(total / limit), counts };
}

/** @returns {Promise<{file: string, filename: string}>} */
async function getPdf(id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest('Invalid report id');
  const report = await Report.findById(id);
  if (!report) throw ApiError.notFound('Report not found');
  const file = report.pdfPath && path.join(cfg.dir, path.basename(report.pdfPath));
  if (!file || !fs.existsSync(file)) throw ApiError.notFound('The PDF for this report is no longer on the server');
  return { file, filename: fileName(report) };
}

module.exports = { generateReport, listReports, getPdf, periodFor, managerEmails };
