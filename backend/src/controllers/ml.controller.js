const RetrainRun = require('../models/RetrainRun');
const ml = require('../services/mlClient');
const { nextRun } = require('../jobs/retrainJob');
const ApiError = require('../utils/ApiError');

// GET /api/ml/model-history
async function modelHistory(_req, res) {
  let history;
  try {
    history = await ml.modelHistory();
  } catch (err) {
    if (err instanceof ml.MlServiceError) throw new ApiError(503, 'The ML service is unavailable');
    throw err;
  }
  const lastRun = await RetrainRun.findOne().sort({ createdAt: -1 }).select('-_id -__v').lean();
  res.json({
    currentVersion: history.current_version,
    versions: history.versions.map((v) => ({
      version: v.version,
      accuracy: v.accuracy,
      macroF1: v.macro_f1,
      date: v.date,
      corrections: v.n_corrections ?? 0,
    })),
    lastRun,
    nextRun: nextRun(),
  });
}

module.exports = { modelHistory };
