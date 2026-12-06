const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { PERMISSION_KEYS } = require('../utils/permissions');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Google-only accounts have no password
    passwordHash: {
      type: String,
      select: false,
      required: function passwordRequired() {
        return this.authProvider !== 'google';
      },
    },
    googleId: { type: String, unique: true, sparse: true, select: false },
    avatarUrl: { type: String }, // https URL (Google) or a small data: image uploaded in Settings
    authProvider: { type: String, enum: ['local', 'google'], default: 'local' }, // how the account was created
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// The role is needed for every permission check, so always load it with the user
function populateRole() {
  this.populate('roleId');
}
userSchema.pre('find', populateRole);
userSchema.pre('findOne', populateRole);

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 12);
};

userSchema.methods.checkPassword = function checkPassword(plain) {
  return this.passwordHash ? bcrypt.compare(plain, this.passwordHash) : Promise.resolve(false);
};

/** Permission keys from the populated role (Admin always has all). */
userSchema.virtual('permissions').get(function permissions() {
  const role = this.roleId;
  if (!role || !role.name) return [];
  return role.name === 'Admin' && role.isSystem ? PERMISSION_KEYS : role.permissions || [];
});

userSchema.virtual('roleName').get(function roleName() {
  return this.roleId?.name;
});

userSchema.methods.can = function can(...needed) {
  const have = this.permissions;
  return needed.some((p) => have.includes(p));
};

// API shape: role is the role's name, permissions are the effective keys; no hash or Google id
userSchema.set('toJSON', {
  virtuals: false,
  transform: (doc, ret) => {
    delete ret.passwordHash;
    delete ret.googleId;
    delete ret.__v;
    if (doc.roleId?.name) {
      ret.roleId = doc.roleId._id;
      ret.role = doc.roleId.name;
      ret.permissions = doc.permissions;
    }
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
