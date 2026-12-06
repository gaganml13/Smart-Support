// Settings > Team & Users, Teams and Roles.
const Role = require('../models/Role');
const Team = require('../models/Team');
const User = require('../models/User');
const Invite = require('../models/Invite');
const ApiError = require('../utils/ApiError');
const { PERMISSIONS } = require('../utils/permissions');
const Ticket = require('../models/Ticket');
const { escapeRegex } = require('../utils/validators');
const { ensureSystemRoles } = require('./access.service');

const nameRe = (name) => new RegExp(`^${escapeRegex(name)}$`, 'i'); // names are unique ignoring case

// ---------------------------------------------------------------- roles

async function listRoles() {
  await ensureSystemRoles();
  const [roles, counts] = await Promise.all([Role.find().sort({ isSystem: -1, name: 1 }), User.aggregate([{ $group: { _id: '$roleId', users: { $sum: 1 } } }])]);
  const byRole = new Map(counts.map((c) => [String(c._id), c.users]));
  return { roles: roles.map((r) => ({ ...r.toJSON(), users: byRole.get(String(r._id)) || 0 })), permissions: PERMISSIONS };
}

const mutable = async (id) => {
  const role = await Role.findById(id);
  if (!role) throw ApiError.notFound('Role not found');
  if (role.isSystem) throw ApiError.forbidden('Built-in roles can’t be changed');
  return role;
};

async function createRole({ name, description, permissions }) {
  if (await Role.exists({ name: nameRe(name) })) throw ApiError.conflict('A role with that name already exists');
  return Role.create({ name, description, permissions: [...new Set(permissions)] });
}

async function updateRole(id, { name, description, permissions }) {
  const role = await mutable(id);
  if (name !== undefined && name !== role.name) {
    if (await Role.exists({ _id: { $ne: id }, name: nameRe(name) })) throw ApiError.conflict('A role with that name already exists');
    role.name = name;
  }
  if (description !== undefined) role.description = description;
  const before = [...role.permissions];
  if (permissions !== undefined) role.permissions = [...new Set(permissions)];
  await role.save();
  try {
    await assertSomeoneCanManageUsers();
  } catch (err) {
    role.permissions = before;
    await role.save();
    throw err;
  }
  return role;
}

async function deleteRole(id) {
  const role = await mutable(id);
  const [users, invites] = await Promise.all([User.countDocuments({ roleId: id }), Invite.countDocuments({ roleId: id, used: false })]);
  if (users || invites) throw ApiError.conflict(`${users} user(s) and ${invites} invite(s) still use this role. Move them to another role first.`);
  await role.deleteOne();
}

// ---------------------------------------------------------------- users

/** At least one active user must keep users.manage, or nobody could fix roles any more. */
async function assertSomeoneCanManageUsers() {
  const users = await User.find({ isActive: true });
  if (!users.some((u) => u.can('users.manage'))) throw ApiError.conflict('At least one active user must be able to manage users');
}

async function listUsers() {
  const [users, teams] = await Promise.all([User.find().sort('name'), Team.find().select('memberIds leadIds')]);
  return users.map((u) => ({
    ...u.toJSON(),
    teamIds: teams.filter((t) => [...t.memberIds, ...t.leadIds].some((id) => String(id) === String(u._id))).map((t) => t._id),
  }));
}

async function updateUser(id, { roleId, teamIds, isActive, name }, actor) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  const self = String(actor._id) === String(id);
  if (self && (roleId !== undefined || isActive === false)) throw ApiError.badRequest('You can’t change your own role or deactivate yourself');

  const previous = { roleId: user.roleId?._id, isActive: user.isActive };
  if (roleId !== undefined) {
    if (!(await Role.exists({ _id: roleId }))) throw ApiError.badRequest('Unknown role');
    user.roleId = roleId;
  }
  if (isActive !== undefined) user.isActive = isActive;
  if (name !== undefined) user.name = name;
  await user.save();
  try {
    await assertSomeoneCanManageUsers();
  } catch (err) {
    await User.updateOne({ _id: id }, { $set: previous });
    throw err;
  }

  if (teamIds !== undefined) {
    const teams = await Team.find();
    const wanted = new Set(teamIds.map(String));
    if (teamIds.some((t) => !teams.some((x) => String(x._id) === String(t)))) throw ApiError.badRequest('Unknown team');
    for (const t of teams) {
      await Team.updateOne({ _id: t._id }, wanted.has(String(t._id)) ? { $addToSet: { memberIds: user._id } } : { $pull: { memberIds: user._id } });
    }
  }
  return (await listUsers()).find((u) => String(u._id) === String(id));
}

// ---------------------------------------------------------------- teams

async function listTeams() {
  const teams = await Team.find().sort({ isFallback: 1, name: 1 });
  const open = await Ticket.aggregate([
    { $match: { status: { $in: ['new', 'pending_approval', 'escalated'] }, team: { $ne: null } } },
    { $group: { _id: '$team', open: { $sum: 1 } } },
  ]);
  const byTeam = new Map(open.map((o) => [String(o._id), o.open]));
  return teams.map((t) => ({ ...t.toJSON(), openTickets: byTeam.get(String(t._id)) || 0 }));
}

async function checkTeamFields({ categories, leadIds, memberIds }, id) {
  if (categories?.length) {
    const clash = await Team.findOne({ _id: { $ne: id }, isActive: true, categories: { $in: categories } });
    if (clash) {
      const taken = categories.filter((c) => clash.categories.includes(c));
      throw ApiError.conflict(`${taken.join(', ')} already handled by the ${clash.name} team`);
    }
  }
  const people = [...new Set([...(leadIds || []), ...(memberIds || [])].map(String))];
  if (people.length && (await User.countDocuments({ _id: { $in: people } })) !== people.length) throw ApiError.badRequest('Unknown user in leads or members');
}

async function createTeam(fields) {
  if (await Team.exists({ name: nameRe(fields.name) })) throw ApiError.conflict('A team with that name already exists');
  await checkTeamFields(fields);
  return Team.create(fields);
}

async function updateTeam(id, fields) {
  const team = await Team.findById(id);
  if (!team) throw ApiError.notFound('Team not found');
  if (team.isFallback && fields.isActive === false) throw ApiError.badRequest('The fallback team can’t be deactivated');
  if (team.isFallback && fields.categories?.length) throw ApiError.badRequest('The fallback team takes every category no other team handles');
  if (fields.name && fields.name !== team.name && (await Team.exists({ _id: { $ne: id }, name: fields.name }))) throw ApiError.conflict('A team with that name already exists');
  await checkTeamFields({ ...fields, categories: fields.isActive === false ? [] : fields.categories }, id);
  team.set(fields);
  await team.save();
  return team;
}

module.exports = { listRoles, createRole, updateRole, deleteRole, listUsers, updateUser, listTeams, createTeam, updateTeam };
