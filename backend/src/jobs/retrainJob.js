// Weekly retraining, Sunday 02:00: send the categories agents corrected since the last run
// to ML /retrain, which keeps the new model only if it beats the live one.
const cron = require('node-cron');
const Ticket = require('../models/Ticket');
const RetrainRun = require('../models/RetrainRun');
const ml = require('../services/mlClient');
const { ml: cfg, analytics } = require('../config/env');
const log = require('../utils/logger')('retrain-job');

const SCHEDULE = '0 2 * * 0';
const TEXT_MAX = 50000; // ML /retrain limit per ticket

let task = null;
let running = false;

/** Corrected tickets as [{text, category}], oldest correction first. */
async function exportCorrections(since, until) {
  const tickets = await Ticket.find({
    'agentCorrection.correctedCategory': { $exists: true, $ne: null },
    'agentCorrection.correctedAt': { ...(since && { $gt: since }), $lte: until },
  })
    .sort({ 'agentCorrection.correctedAt': 1 })
    .select('subject body agentCorrection.correctedCategory')
    .lean();
  // Same text the pipeline classifies (services/pipeline.js)
  return tickets
    .map((t) => ({ text: `${t.subject}\n${t.body}`.slice(0, TEXT_MAX).trim(), category: t.agentCorrection.correctedCategory }))
    .filter((c) => c.text);
}

/** Run once. Returns the saved RetrainRun, or null if a run is already in progress. */
async function runRetrain(now = new Date()) {
  if (running) return null;
  running = true;
  try {
    const last = await RetrainRun.findOne({ status: { $ne: 'failed' } }).sort({ until: -1 }).lean();
    const run = { since: last?.until, until: now };
    try {
      const corrections = await exportCorrections(run.since, run.until);
      run.correctionsSent = corrections.length;
      if (!corrections.length) {
        run.status = 'skipped';
        log.info('No new corrections, nothing to retrain');
      } else {
        const result = await ml.retrain(corrections);
        Object.assign(run, {
          status: 'success',
          accepted: result.accepted,
          version: result.version,
          accuracy: result.accuracy,
          previousAccuracy: result.previous_accuracy,
        });
        log.info(result.accepted ? 'New model is live' : 'Kept the current model (no improvement)', {
          version: result.version,
          accuracy: result.accuracy,
          previousAccuracy: result.previous_accuracy,
          corrections: corrections.length,
          skipped: result.n_skipped,
        });
      }
    } catch (err) {
      run.status = 'failed';
      run.error = err.message;
      log.error('Retrain failed; these corrections will be sent again next run', { error: err.message });
    }
    return await RetrainRun.create(run);
  } finally {
    running = false;
  }
}

function startRetrainJob() {
  if (!cfg.retrainEnabled) return log.info('Retrain job disabled (RETRAIN_SCHEDULER_ENABLED=false)');
  const tick = () => runRetrain().catch((err) => log.error('Retrain job crashed', { error: err.message }));
  task = cron.schedule(SCHEDULE, tick, { timezone: analytics.timezone, noOverlap: true });
  log.info('Retrain job started', { schedule: 'Sun 02:00', timezone: analytics.timezone });
}

function stopRetrainJob() {
  task?.stop();
  task = null;
}

/** Next scheduled run (null when the job is off). */
const nextRun = () => task?.getNextRun() || null;

module.exports = { startRetrainJob, stopRetrainJob, runRetrain, exportCorrections, nextRun };
