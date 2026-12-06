const mongoose = require('mongoose');
const { ALERT_SEVERITIES, ALERT_STATUSES } = require('../utils/constants');

const alertSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    clusterKeyword: { type: String, required: true, trim: true, lowercase: true },
    ticketIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Ticket' }],
    count: { type: Number, default: 0, min: 0 },
    severity: { type: String, enum: ALERT_SEVERITIES, default: 'medium' },
    status: { type: String, enum: ALERT_STATUSES, default: 'active' },
    firstSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true, versionKey: false }
);

alertSchema.index({ status: 1, createdAt: -1 });
alertSchema.index({ clusterKeyword: 1, status: 1 });

module.exports = mongoose.model('Alert', alertSchema);
