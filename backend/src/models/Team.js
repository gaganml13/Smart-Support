const mongoose = require('mongoose');
const { CATEGORIES } = require('../utils/constants');

const { ObjectId } = mongoose.Schema.Types;

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300 },
    // Ticket categories this team handles. Anything no team claims goes to the fallback team.
    categories: { type: [{ type: String, enum: CATEGORIES }], default: [] },
    leadIds: [{ type: ObjectId, ref: 'User' }],
    memberIds: [{ type: ObjectId, ref: 'User' }],
    notifyEmail: { type: String, trim: true, lowercase: true }, // team inbox for escalations and spike alerts
    isActive: { type: Boolean, default: true },
    isFallback: { type: Boolean, default: false }, // receives categories no other team handles
    lastAssignedId: { type: ObjectId, ref: 'User' }, // round-robin cursor
  },
  { timestamps: true }
);

teamSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    delete ret.lastAssignedId;
    return ret;
  },
});

module.exports = mongoose.model('Team', teamSchema);
