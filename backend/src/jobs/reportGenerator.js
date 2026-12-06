// Scheduled reports: every Monday 09:00 (previous week) and the 1st of the month 09:00
// (previous month). Each run builds the PDF, saves a Report and emails the managers.
const cron = require('node-cron');
const { generateReport } = require('../services/report.service');
const { reports: cfg, analytics } = require('../config/env');
const log = require('../utils/logger')('report-generator');

const SCHEDULES = { weekly: '0 9 * * 1', monthly: '0 9 1 * *' };
let tasks = {};

async function run(type) {
  try {
    await generateReport({ type, email: true });
  } catch (err) {
    log.error('Scheduled report failed', { type, error: err.message });
  }
}

function startReportScheduler() {
  if (!cfg.enabled) return log.info('Report scheduler disabled (REPORT_SCHEDULER_ENABLED=false)');
  for (const [type, expr] of Object.entries(SCHEDULES)) {
    tasks[type] = cron.schedule(expr, () => run(type), { timezone: analytics.timezone, noOverlap: true });
  }
  log.info('Report scheduler started', { weekly: 'Mon 09:00', monthly: '1st 09:00', timezone: analytics.timezone });
}

function stopReportScheduler() {
  Object.values(tasks).forEach((t) => t.stop());
  tasks = {};
}

/** Next run of each running schedule (null when the scheduler is off). */
function nextRuns() {
  return Object.fromEntries(Object.keys(SCHEDULES).map((type) => [type, tasks[type]?.getNextRun() || null]));
}

module.exports = { startReportScheduler, stopReportScheduler, nextRuns, run };
