const mongoose = require('mongoose');

// One document (key "global") holding only what an admin changed; .env supplies the defaults.
const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    autoThreshold: Number,
    reviewThreshold: Number,
    spikeThreshold: Number,
    autoReply: { type: Map, of: Boolean }, // category -> auto-reply on/off
    slaHours: { type: Map, of: Number }, // priority -> hours
    kbMigrated: Boolean, // data/knowledgeBase.json imported into MongoDB
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
