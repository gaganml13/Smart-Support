const Invite = require('../models/Invite');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { sendInternal } = require('./emailSender');
const { escapeHtml } = require('../utils/emailTemplate');
const { spike } = require('../config/env');
const Role = require('../models/Role');
const Team = require('../models/Team');
const { ensureSystemRoles } = require('./access.service');

const signUpLink = (email, token) => `${spike.dashboardUrl}/register?${new URLSearchParams({ invite: token, email })}`;

/**
 * Create (or replace) the invite for an email and send the sign-up link.
 * A failed email doesn't undo the invite: the link is returned so the manager can pass it on.
 */
async function createInvite({ email, roleId, teamId }, inviter) {
  await ensureSystemRoles();
  const [role, team] = await Promise.all([Role.findById(roleId), teamId ? Team.findById(teamId) : null]);
  if (!role) throw ApiError.badRequest('Unknown role');
  if (teamId && !team) throw ApiError.badRequest('Unknown team');
  const address = email.toLowerCase().trim();
  if (await User.exists({ email: address })) throw ApiError.conflict('That person already has an account');

  await Invite.deleteMany({ email: address, used: false });
  const { invite, token } = await Invite.issue({ email: address, roleId: role._id, teamId: team?._id, invitedBy: inviter.id });
  const link = signUpLink(address, token);

  let emailSent = true;
  try {
    await sendInternal(
      address,
      `${inviter.name} invited you to SupportIQ`,
      `<p>${escapeHtml(inviter.name)} invited you to join SupportIQ as <b>${escapeHtml(role.name)}</b>${team ? ` on the <b>${escapeHtml(team.name)}</b> team` : ''}.</p>
       <p><a href="${escapeHtml(link)}">Create your account</a></p>
       <p>This link works for ${Invite.INVITE_DAYS} days and only for ${escapeHtml(address)}.</p>`
    );
  } catch {
    emailSent = false; // already logged by the sender
  }
  return { invite: await Invite.findById(invite._id).populate('roleId', 'name').populate('teamId', 'name'), link, emailSent };
}

const listInvites = () =>
  Invite.find({ used: false }).sort('-createdAt').populate('invitedBy', 'name email').populate('roleId', 'name').populate('teamId', 'name');

async function revokeInvite(id) {
  const invite = await Invite.findOneAndDelete({ _id: id, used: false });
  if (!invite) throw ApiError.notFound('Invite not found or already used');
}

module.exports = { createInvite, listInvites, revokeInvite };
