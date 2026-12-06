// Roles, teams and what each user may see. Also the startup setup/migration (ensureAccessData).
const mongoose = require('mongoose');
const Role = require('../models/Role');
const Team = require('../models/Team');
const User = require('../models/User');
const Invite = require('../models/Invite');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const { SYSTEM_ROLES, LEGACY_ROLE_NAMES } = require('../utils/permissions');
const log = require('../utils/logger')('access');

const DEFAULT_TEAMS = [
  { name: 'Billing', description: 'Payments, invoices and refunds', categories: ['billing', 'refund'] },
  { name: 'Technical', description: 'Bugs, outages and product questions', categories: ['technical', 'feature_request'] },
  { name: 'Accounts', description: 'Sign-in, access and account changes', categories: ['account'] },
  { name: 'General', description: 'Everything no other team handles', categories: [], isFallback: true },
];

let rolesReady;

/** System roles exist and have the current permission lists. Safe to call often. */
function ensureSystemRoles() {
  rolesReady ??= Promise.all(
    SYSTEM_ROLES.map((r) =>
      Role.findOneAndUpdate({ name: r.name }, { $set: { description: r.description, permissions: r.permissions, isSystem: true } }, { upsert: true, new: true })
    )
  ).catch((err) => {
    rolesReady = undefined;
    throw err;
  });
  return rolesReady;
}

async function roleByName(name) {
  await ensureSystemRoles();
  return Role.findOne({ name });
}

async function ensureDefaultTeams() {
  if (await Team.estimatedDocumentCount()) return;
  await Team.insertMany(DEFAULT_TEAMS);
  log.info('Created the default teams', { teams: DEFAULT_TEAMS.map((t) => t.name) });
}

/** Users and invites from before configurable roles: map agent/lead/manager to roles; keep their access. */
async function migrateLegacyUsers() {
  const roles = Object.fromEntries((await Role.find({ isSystem: true })).map((r) => [r.name, r._id]));
  const legacy = await User.collection.find({ roleId: { $exists: false } }).project({ role: 1 }).toArray();
  if (legacy.length) {
    const teams = await Team.find({ isActive: true });
    for (const u of legacy) {
      const name = LEGACY_ROLE_NAMES[u.role] || 'Agent';
      await User.collection.updateOne({ _id: u._id }, { $set: { roleId: roles[name] }, $unset: { role: '' } });
      // Everyone used to see every ticket: keep that by putting them in every team (admins can trim this)
      for (const t of teams) await Team.updateOne({ _id: t._id }, { $addToSet: name === 'Team Lead' ? { leadIds: u._id, memberIds: u._id } : { memberIds: u._id } });
    }
    log.info('Migrated users to roles', { users: legacy.length });
  }
  for (const i of await Invite.collection.find({ roleId: { $exists: false } }).project({ role: 1 }).toArray()) {
    await Invite.collection.updateOne({ _id: i._id }, { $set: { roleId: roles[LEGACY_ROLE_NAMES[i.role] || 'Agent'] }, $unset: { role: '' } });
  }
}

/** Tickets from before teams get the team that handles their category. */
async function backfillTicketTeams() {
  const teams = await Team.find({ isActive: true });
  let n = 0;
  for (const t of teams.filter((x) => x.categories.length)) {
    n += (await Ticket.updateMany({ team: { $exists: false }, category: { $in: t.categories } }, { $set: { team: t._id } })).modifiedCount;
  }
  const fallback = teams.find((t) => t.isFallback);
  if (fallback) n += (await Ticket.updateMany({ team: { $exists: false } }, { $set: { team: fallback._id } })).modifiedCount;
  if (n) log.info('Assigned teams to existing tickets', { tickets: n });
}

/** Startup: system roles, default teams, user and ticket migration. Idempotent. */
async function ensureAccessData() {
  await ensureSystemRoles();
  await ensureDefaultTeams();
  await migrateLegacyUsers();
  await backfillTicketTeams();
}

// ---------------------------------------------------------------- visibility

/** Ids of the teams the user leads or belongs to. */
const teamIdsOf = (userId) => Team.find({ $or: [{ memberIds: userId }, { leadIds: userId }] }).distinct('_id');

/**
 * Mongo filter for the tickets this user may see: {} for everything, or their teams' tickets
 * plus anything assigned to them. 403 if the role can't view tickets at all.
 */
async function ticketScope(user) {
  if (user.can('tickets.view_all')) return {};
  if (!user.can('tickets.view_team')) throw ApiError.forbidden();
  return { $or: [{ team: { $in: await teamIdsOf(user._id) } }, { assignedTo: user._id }] };
}

/** Same rule for one loaded ticket. */
async function canSeeTicket(user, ticket) {
  if (user.can('tickets.view_all')) return true;
  if (!user.can('tickets.view_team')) return false;
  if (ticket.assignedTo && String(ticket.assignedTo._id || ticket.assignedTo) === String(user._id)) return true;
  if (!ticket.team) return false;
  return (await teamIdsOf(user._id)).some((id) => String(id) === String(ticket.team._id || ticket.team));
}

/** Alerts: everyone who can manage alerts or see all tickets sees all; others see their teams' alerts. */
async function alertScope(user) {
  if (user.can('tickets.view_all', 'alerts.manage')) return {};
  if (!user.can('tickets.view_team')) throw ApiError.forbidden();
  return { team: { $in: await teamIdsOf(user._id) } };
}

const validObjectId = (id) => mongoose.isValidObjectId(id);

module.exports = {
  ensureAccessData,
  ensureSystemRoles,
  roleByName,
  teamIdsOf,
  ticketScope,
  canSeeTicket,
  alertScope,
  validObjectId,
};
