const ApiError = require('../utils/ApiError');
const { isEmail, isNonEmptyString } = require('../utils/validators');
const { ROLES } = require('../utils/constants');
const { registerUser, loginUser, signToken } = require('../services/auth.service');

// POST /api/auth/register
// Anyone can self-register as an agent; only a logged-in manager can assign lead/manager
async function register(req, res) {
  const { name, email, password, role = 'agent' } = req.body || {};

  if (!isNonEmptyString(name, 100)) throw ApiError.badRequest('name is required');
  if (!isEmail(email)) throw ApiError.badRequest('A valid email is required');
  if (typeof password !== 'string' || password.length < 8) {
    throw ApiError.badRequest('password must be at least 8 characters');
  }
  if (!ROLES.includes(role)) throw ApiError.badRequest(`role must be one of: ${ROLES.join(', ')}`);
  if (role !== 'agent' && req.user?.role !== 'manager') {
    throw ApiError.forbidden('Only a manager can create lead or manager accounts');
  }

  const user = await registerUser({ name: name.trim(), email, password, role });
  res.status(201).json({ user, token: signToken(user) });
}

// POST /api/auth/login
async function login(req, res) {
  const { email, password } = req.body || {};
  if (!isEmail(email) || typeof password !== 'string' || !password) {
    throw ApiError.badRequest('email and password are required');
  }
  const { user, token } = await loginUser(email, password);
  res.json({ user, token });
}

module.exports = { register, login };
