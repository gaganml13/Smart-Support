const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { jwtSecret, jwtExpiresIn, jwtRefreshSecret, refreshTokenDays } = require('../config/env');

function signToken(user) {
  return jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: jwtExpiresIn });
}

// Refresh tokens use their own secret and a `typ` claim, so one can never pass as an access token
function signRefreshToken(user) {
  return jwt.sign({ sub: user.id, typ: 'refresh' }, jwtRefreshSecret, { expiresIn: `${refreshTokenDays}d` });
}

// Valid refresh token -> { user, token } with a fresh access token; throws 401 otherwise
async function refreshAccess(refreshToken) {
  let payload;
  try {
    payload = jwt.verify(refreshToken || '', jwtRefreshSecret);
  } catch {
    throw ApiError.unauthorized('Session expired, please sign in again');
  }
  if (payload.typ !== 'refresh') throw ApiError.unauthorized('Session expired, please sign in again');

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw ApiError.unauthorized('Account not found or disabled');
  return { user, token: signToken(user) };
}

async function loginUser(email, password) {
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
  // Same error for unknown email and wrong password
  if (!user || !(await user.checkPassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!user.isActive) throw ApiError.forbidden('Account is disabled');
  return { user, token: signToken(user) };
}

const AVATAR_MAX = 60000; // chars; the browser sends a ~128px picture

/** PATCH /me: name and picture (https URL, small data: image, or null to remove). */
async function updateProfile(user, { name, avatarUrl }) {
  if (name !== undefined) user.name = name;
  if (avatarUrl !== undefined) user.avatarUrl = avatarUrl || undefined;
  await user.save();
  return user;
}

/** Google-only accounts have no password yet, so they may set one without the current one. */
async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (user.passwordHash && !(await user.checkPassword(currentPassword || ''))) throw ApiError.badRequest('Current password is wrong', { currentPassword: 'Current password is wrong' });
  await user.setPassword(newPassword);
  await user.save();
}

module.exports = { AVATAR_MAX, updateProfile, changePassword, signToken, signRefreshToken, refreshAccess, loginUser };
