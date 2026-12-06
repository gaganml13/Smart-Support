const { rateLimit } = require('express-rate-limit');
const ApiError = require('../utils/ApiError');
const { feedbackLimit, authLimit } = require('../config/env');

// Per client IP, in memory, per backend process
const limiter = ({ max, windowMinutes }, what, options) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-8', // RateLimit headers, plus Retry-After on 429
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, `Too many ${what}. Please try again in ${windowMinutes} minutes or less.`)),
    ...options,
  });

// Public form
const feedbackLimiter = limiter(feedbackLimit, 'submissions');
// Sign-in: only failures count, so normal use is never blocked
const loginLimiter = limiter(authLimit, 'sign-in attempts', { skipSuccessfulRequests: true });
const googleLimiter = limiter(authLimit, 'sign-in attempts', { skipSuccessfulRequests: true });
const registerLimiter = limiter(authLimit, 'sign-up attempts');

module.exports = { feedbackLimiter, loginLimiter, googleLimiter, registerLimiter };
