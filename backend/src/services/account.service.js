// Who may create an account, and with which role. Used by password sign-up and Google sign-in.
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const Invite = require('../models/Invite');
const Team = require('../models/Team');
const { roleByName } = require('./access.service');
const ApiError = require('../utils/ApiError');
const { googleClientId, allowedEmailDomains } = require('../config/env');

const NOT_INVITED = 'Ask your manager for an invite';
const USE_INVITE_LINK = 'Open the sign-up link in your invitation email to finish signing up';

// One account change at a time, so two parallel first sign-ups can't both become manager
// and one invite can't be used twice (single backend process).
let queue = Promise.resolve();
function serialized(task) {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
}

const needsSetup = async () => !(await User.exists({}));

/**
 * Role (and team) for a new account, or 403.
 * `emailProven`: Google verified the address. Without that, using an invite needs the token
 * from the emailed link, otherwise anyone who guesses an invited address could take its role.
 */
async function admit(email, { inviteToken, emailProven }) {
  if (await needsSetup()) return { roleId: (await roleByName('Manager'))._id };

  const invite = await Invite.findOne({ email, used: false, expiresAt: { $gt: new Date() } })
    .sort('-createdAt')
    .select('+token');
  if (invite) {
    if (!emailProven && !invite.matches(inviteToken)) throw ApiError.forbidden(USE_INVITE_LINK);
    return { roleId: invite.roleId, teamId: invite.teamId };
  }
  if (allowedEmailDomains.includes(email.slice(email.lastIndexOf('@') + 1))) return { roleId: (await roleByName('Agent'))._id };
  throw ApiError.forbidden(NOT_INVITED);
}

async function createAccount(email, fields, { password, ...proof }) {
  const { roleId, teamId } = await admit(email, proof);
  const user = new User({ ...fields, email, roleId });
  if (password) await user.setPassword(password);
  await user.save();
  // Invited into a team, otherwise the fallback team so a new agent can see tickets
  const team = teamId ? { _id: teamId } : await Team.findOne({ isFallback: true, isActive: true }).select('_id');
  if (team) await Team.updateOne({ _id: team._id }, { $addToSet: { memberIds: user._id } });
  await Invite.updateMany({ email, used: false }, { used: true });
  return User.findById(user._id);
}

const signUp = ({ name, email, password, inviteToken }) =>
  serialized(async () => {
    const address = email.toLowerCase().trim();
    if (await User.exists({ email: address })) throw ApiError.conflict('Email already registered');
    return createAccount(address, { name, authProvider: 'local' }, { password, inviteToken, emailProven: false });
  });

let googleClient;

/** Verified claims of a Google ID token. */
async function verifyGoogleToken(credential) {
  if (!googleClientId) throw new ApiError(503, 'Google sign-in is not configured');
  googleClient ??= new OAuth2Client(googleClientId);
  let claims;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: googleClientId });
    claims = ticket.getPayload();
  } catch {
    throw ApiError.unauthorized('Google sign-in failed. Please try again.');
  }
  if (!claims?.sub || !claims.email || claims.email_verified !== true) {
    throw ApiError.unauthorized('Your Google account has no verified email address');
  }
  return claims;
}

/** Existing user (linked by Google id or email) or a new one under the sign-up rules. */
async function googleSignIn(credential) {
  const claims = await verifyGoogleToken(credential);
  const email = claims.email.toLowerCase().trim();
  const avatarUrl = claims.picture || undefined;

  return serialized(async () => {
    const user =
      (await User.findOne({ googleId: claims.sub }).select('+googleId')) ||
      (await User.findOne({ email }).select('+googleId'));
    if (!user) {
      const name = (claims.name || email.split('@')[0]).trim().slice(0, 100);
      const fields = { name, googleId: claims.sub, avatarUrl, authProvider: 'google' };
      return { user: await createAccount(email, fields, { emailProven: true }), created: true };
    }
    if (!user.isActive) throw ApiError.forbidden('Account is disabled');
    if (user.googleId && user.googleId !== claims.sub) {
      throw ApiError.forbidden('This email is linked to a different Google account');
    }
    user.googleId = claims.sub;
    if (avatarUrl) user.avatarUrl = avatarUrl;
    await user.save();
    return { user, created: false };
  });
}

module.exports = { signUp, googleSignIn, needsSetup };
