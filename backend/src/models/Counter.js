const mongoose = require('mongoose');

// Atomic sequence generator (used for TKT-#### numbers)
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number },
  },
  { versionKey: false }
);

// Returns offset + n, where n = 1, 2, 3... (offset 1000 -> 1001, 1002, ...)
counterSchema.statics.next = async function next(name, offset = 1000) {
  const doc = await this.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return offset + doc.seq;
};

module.exports = mongoose.model('Counter', counterSchema);
