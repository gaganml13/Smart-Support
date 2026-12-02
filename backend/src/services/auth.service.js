const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { jwtSecret, jwtExpiresIn } = require('../config/env');

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: jwtExpiresIn });
}

async function registerUser({ name, email, password, role }) {
  const exists = await User.exists({ email: email.toLowerCase().trim() });
  if (exists) throw ApiError.conflict('Email already registered');

  const user = new User({ name, email, role });
  await user.setPassword(password);
  await user.save();
  return user;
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

module.exports = { signToken, registerUser, loginUser };
