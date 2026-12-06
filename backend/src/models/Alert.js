const mongoose = require('mongoose');
const { ALERT_SEVERITIES, ALERT_STATUSES } = require('../utils/constants');

const alertSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    clusterKeyword: { type: String, required: true, trim: true, lowercase: true },
    keywords: { type: [String], default: [] }, // most common keywords in the cluster
    ticketIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Ticket' }],
    count: { type: Number, default: 0, min: 0 }, // distinct tickets linked to the alert so far
    lastWindowCount: { type: Number, default: 0 }, // cluster size in the most recent detection window
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' }, // team most of the tickets belong to; its leads are notified
    severity: { type: String, enum: ALERT_SEVERITIES, default: 'medium' },
    status: { type: String, enum: ALERT_STATUSES, default: 'active' },
    firstSeenAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
    // Normalised mean embedding of the cluster; used to recognise the same spike in later runs
    centroid: { type: [Number], select: false },
    statusChangedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    statusChangedAt: { type: Date },
  },
  { timestamps: true, versionKey: false }
);

alertSchema.index({ status: 1, createdAt: -1 });
alertSchema.index({ clusterKeyword: 1, status: 1 });

module.exports = mongoose.model('Alert', alertSchema);
