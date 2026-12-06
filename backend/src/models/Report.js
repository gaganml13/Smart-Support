const mongoose = require('mongoose');
const { REPORT_TYPES } = require('../utils/constants');

const reportSchema = new mongoose.Schema(
  {
    type: { type: String, enum: REPORT_TYPES, required: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    metrics: { type: mongoose.Schema.Types.Mixed, default: {} },
    insights: { type: [String], default: [] },
    pdfPath: { type: String }, // file name inside REPORTS_DIR
    emailedTo: { type: [String], default: [] },
    emailedAt: { type: Date },
    emailError: { type: String },
  },
  { timestamps: true, versionKey: false }
);

reportSchema.index({ type: 1, periodStart: -1 }, { unique: true });

module.exports = mongoose.model('Report', reportSchema);
