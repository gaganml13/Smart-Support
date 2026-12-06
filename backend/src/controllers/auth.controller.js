const { loginUser, signToken, signRefreshToken, refreshAccess } = require('../services/auth.service');
const { signUp, googleSignIn, needsSetup } = require('../services/account.service');
const { cookieSecure, refreshTokenDays } = require('../config/env');

// httpOnly: page scripts can't read it. Path-scoped so it's only sent to /api/auth/*.
// SameSite=Lax: browsers don't attach it to cross-site POSTs (CSRF).
const REFRESH_COOKIE = 'siq_refresh';
const cookieOptions = () => ({
  httpOnly: true,
  secure: cookieSecure,
  sameSite: 'lax',
  path: '/api/auth',
});

function setRefreshCookie(res, user) {
  res.cookie(REFRESH_COOKIE, signRefreshToken(user), {
    ...cookieOptions(),
    maxAge: refreshTokenDays * 24 * 60 * 60 * 1000,
  });
}

// Minimal Cookie header parser (avoids a dependency for one cookie)
function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

// Same session as a normal login: access token in the body, refresh token in the cookie
function startSession(res, user, status = 200) {
  setRefreshCookie(res, user);
  res.status(status).json({ user, token: signToken(user) });
}

// GET /api/auth/setup-status -> { needsSetup } (true until the first account exists)
async function setupStatus(_req, res) {
  res.json({ needsSetup: await needsSetup() });
}

// POST /api/auth/register { name, email, password, confirmPassword, inviteToken? }
// The role comes from the server's sign-up rules (services/account.service.js), never the client
async function register(req, res) {
  startSession(res, await signUp(req.body), 201);
}

// POST /api/auth/google { credential } (Google ID token)
async function google(req, res) {
  const { user, created } = await googleSignIn(req.body.credential);
  startSession(res, user, created ? 201 : 200);
}

// POST /api/auth/login
async function login(req, res) {
  const { email, password } = req.body || {};
  const { user, token } = await loginUser(email, password);
  setRefreshCookie(res, user);
  res.json({ user, token });
}

// POST /api/auth/refresh  (refresh cookie) -> { user, token }; also renews the cookie
async function refresh(req, res) {
  try {
    const { user, token } = await refreshAccess(readCookie(req, REFRESH_COOKIE));
    setRefreshCookie(res, user);
    res.json({ user, token });
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
    throw err;
  }
}

// POST /api/auth/logout -> clears the refresh cookie
async function logout(_req, res) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
  res.status(204).end();
}

module.exports = { setupStatus, register, login, google, refresh, logout };
