const mongoose = require('mongoose');
const { CATEGORIES } = require('../utils/constants');

const kbEntrySchema = new mongoose.Schema(
  {
    entryId: { type: String, required: true, unique: true }, // stable id stored on tickets (kept from the old JSON file)
    category: { type: String, enum: CATEGORIES, required: true, index: true },
    question: { type: String, required: true, trim: true, maxlength: 300 },
    keywords: { type: [String], default: [] },
    answer: { type: String, required: true, trim: true, maxlength: 5000 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

kbEntrySchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('KbEntry', kbEntrySchema);
