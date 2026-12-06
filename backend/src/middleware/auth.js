const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { jwtSecret } = require('../config/env');

// Resolve the user from a Bearer token; returns null if no token
async function userFromRequest(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;

  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    throw ApiError.unauthorized('Invalid or expired token');
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw ApiError.unauthorized('Account not found or disabled');
  return user;
}

// Require a valid token
async function requireAuth(req, _res, next) {
  const user = await userFromRequest(req);
  if (!user) throw ApiError.unauthorized();
  req.user = user;
  next();
}

// Attach user if a token is present, but don't require one
async function optionalAuth(req, _res, next) {
  req.user = await userFromRequest(req);
  next();
}

// Usage: requirePermission('analytics.view'); the user needs ANY of the listed permissions.
// Must run after requireAuth.
const requirePermission = (...permissions) => (req, _res, next) => {
  if (!req.user) throw ApiError.unauthorized();
  if (!req.user.can(...permissions)) throw ApiError.forbidden();
  next();
};

module.exports = { requireAuth, optionalAuth, requirePermission };
