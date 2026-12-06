const crypto = require('crypto');
const mongoose = require('mongoose');

const INVITE_DAYS = 7;
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const inviteSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' }, // joins this team on sign-up
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // SHA-256 of the token in the emailed link; the token itself is never stored
    token: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true },
    used: { type: Boolean, default: false },
  },
  { timestamps: true }
);

/** New invite document plus the raw token for its sign-up link. */
inviteSchema.statics.issue = async function issue({ email, roleId, teamId, invitedBy }) {
  const token = crypto.randomBytes(32).toString('hex');
  const invite = await this.create({
    email,
    roleId,
    teamId,
    invitedBy,
    token: hashToken(token),
    expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
  });
  return { invite, token };
};

inviteSchema.methods.matches = function matches(token) {
  return Boolean(token) && hashToken(token) === this.token;
};

inviteSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.token;
    delete ret.__v;
    ret.status = ret.used ? 'used' : ret.expiresAt < new Date() ? 'expired' : 'pending';
    return ret;
  },
});

const Invite = mongoose.model('Invite', inviteSchema);
Invite.INVITE_DAYS = INVITE_DAYS;
module.exports = Invite;
