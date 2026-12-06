const { Schema, model } = require('mongoose');

// One run of jobs/retrainJob.js. The next run sends corrections made after `until` of the
// last run that did not fail, so a failed run is retried with the same corrections.
const retrainRunSchema = new Schema(
  {
    since: { type: Date }, // absent on the first run
    until: { type: Date, required: true },
    status: { type: String, enum: ['success', 'skipped', 'failed'], required: true },
    correctionsSent: { type: Number, default: 0 },
    accepted: { type: Boolean },
    version: { type: Number }, // live model after the run
    accuracy: { type: Number }, // candidate, on the fixed test set
    previousAccuracy: { type: Number },
    error: { type: String },
  },
  { timestamps: true }
);

retrainRunSchema.index({ createdAt: -1 });

module.exports = model('RetrainRun', retrainRunSchema);
