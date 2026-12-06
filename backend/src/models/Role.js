const mongoose = require('mongoose');
const { PERMISSION_KEYS } = require('../utils/permissions');

const roleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 200 },
    permissions: { type: [{ type: String, enum: PERMISSION_KEYS }], default: [] },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true }
);

roleSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Role', roleSchema);
