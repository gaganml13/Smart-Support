const admin = require('../services/admin.service');
const settings = require('../services/settings.service');
const kb = require('../services/knowledgeBase');
const { updateProfile, changePassword } = require('../services/auth.service');
const { CATEGORIES, PRIORITIES } = require('../utils/constants');

// ---- /me
const me = async (req, res) => res.json({ user: req.user });
const updateMe = async (req, res) => res.json({ user: await updateProfile(req.user, req.body) });
async function password(req, res) {
  await changePassword(req.user._id, req.body);
  res.status(204).end();
}

// ---- /users
const listUsers = async (_req, res) => res.json({ users: await admin.listUsers() });
const updateUser = async (req, res) => res.json({ user: await admin.updateUser(req.params.id, req.body, req.user) });

// ---- /teams
const listTeams = async (_req, res) => res.json({ teams: await admin.listTeams(), categories: CATEGORIES });
const createTeam = async (req, res) => res.status(201).json({ team: await admin.createTeam(req.body) });
const updateTeam = async (req, res) => res.json({ team: await admin.updateTeam(req.params.id, req.body) });

// ---- /roles
const listRoles = async (_req, res) => res.json(await admin.listRoles());
const createRole = async (req, res) => res.status(201).json({ role: await admin.createRole(req.body) });
const updateRole = async (req, res) => res.json({ role: await admin.updateRole(req.params.id, req.body) });
async function deleteRole(req, res) {
  await admin.deleteRole(req.params.id);
  res.status(204).end();
}

// ---- /settings
const settingsPayload = (values) => ({ settings: values, defaults: settings.defaults(), categories: CATEGORIES, priorities: PRIORITIES });
const getSettings = async (_req, res) => res.json(settingsPayload(await settings.load()));
const updateSettings = async (req, res) => res.json(settingsPayload(await settings.update(req.body)));
const resetSettings = async (_req, res) => res.json(settingsPayload(await settings.reset()));

// ---- /kb
const listKb = async (req, res) => res.json({ entries: await kb.list(req.query), categories: CATEGORIES });
const createKb = async (req, res) => res.status(201).json({ entry: await kb.create(req.body) });
const updateKb = async (req, res) => res.json({ entry: await kb.update(req.params.id, req.body) });
async function deleteKb(req, res) {
  await kb.remove(req.params.id);
  res.status(204).end();
}

module.exports = { me, updateMe, password, listUsers, updateUser, listTeams, createTeam, updateTeam, listRoles, createRole, updateRole, deleteRole, getSettings, updateSettings, resetSettings, listKb, createKb, updateKb, deleteKb };
