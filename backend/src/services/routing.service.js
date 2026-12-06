// Team routing: which team handles a ticket, who it is assigned to, and who gets notified.
const Team = require('../models/Team');
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const { pipeline } = require('../config/env');
const { firstName } = require('./knowledgeBase');

const OPEN_STATUSES = ['new', 'pending_approval', 'escalated'];

/** Active team that handles the category, else the fallback team (General), else null. */
async function teamForCategory(category) {
  const teams = await Team.find({ isActive: true });
  return (category && teams.find((t) => t.categories.includes(category))) || teams.find((t) => t.isFallback) || null;
}

/**
 * Active team member with the fewest open tickets; ties go round-robin (the member after the
 * one who got the previous ticket). Only people whose role can reply are considered; a team
 * with no available members falls back to its leads.
 */
async function pickAssignee(team) {
  const pool = async (ids) => {
    const users = await User.find({ _id: { $in: ids }, isActive: true });
    const order = ids.map(String);
    return users.filter((u) => u.can('tickets.reply')).sort((a, b) => order.indexOf(String(a._id)) - order.indexOf(String(b._id)));
  };
  const candidates = (await pool(team.memberIds)).length ? await pool(team.memberIds) : await pool(team.leadIds);
  if (!candidates.length) return null;

  const rows = await Ticket.aggregate([
    { $match: { assignedTo: { $in: candidates.map((u) => u._id) }, status: { $in: OPEN_STATUSES } } },
    { $group: { _id: '$assignedTo', open: { $sum: 1 } } },
  ]);
  const open = new Map(rows.map((r) => [String(r._id), r.open]));
  const load = (u) => open.get(String(u._id)) || 0;
  const least = Math.min(...candidates.map(load));
  const tied = candidates.filter((u) => load(u) === least);

  const cursor = candidates.findIndex((u) => String(u._id) === String(team.lastAssignedId));
  const next = tied.find((u) => candidates.indexOf(u) > cursor) || tied[0];
  await Team.updateOne({ _id: team._id }, { $set: { lastAssignedId: next._id } });
  return next;
}

/** Timeline entry ("Assigned to Priya (Billing) by AI"). The caller saves the ticket. */
function recordAssignment(ticket, text) {
  ticket.conversation.push({ from: 'system', body: text, sentAt: new Date() });
}

/**
 * Give the ticket to a member of its team (the pipeline does this for tickets that need a human).
 * Leaves an existing assignee alone. Returns the assignee or null. Doesn't save.
 */
async function autoAssign(ticket, { by = 'AI' } = {}) {
  if (ticket.assignedTo) return null;
  const team = ticket.team ? await Team.findById(ticket.team) : null;
  if (!team) return null;
  const user = await pickAssignee(team);
  if (!user) {
    recordAssignment(ticket, `Routed to ${team.name}; no available team member to assign`);
    return null;
  }
  ticket.assignedTo = user._id;
  recordAssignment(ticket, `Assigned to ${firstName(user.name) || user.name} (${team.name}) by ${by}`);
  return user;
}

const unique = (list) => [...new Set(list.filter(Boolean).map((e) => String(e).trim().toLowerCase()))];
const emailsOf = async (ids) => (await User.find({ _id: { $in: ids }, isActive: true }).select('email').lean()).map((u) => u.email);

/** Active users whose role is Manager or Admin. */
async function managerEmails() {
  const users = await User.find({ isActive: true });
  return users.filter((u) => ['Manager', 'Admin'].includes(u.roleName)).map((u) => u.email);
}

/**
 * Who hears about an escalated ticket: the assigned agent and the team inbox; for critical
 * priority also the team's leads and the managers. Falls back to SUPPORT_TEAM_EMAIL.
 */
async function escalationRecipients(ticket) {
  const team = ticket.team ? await Team.findById(ticket.team) : null;
  const to = [];
  if (ticket.assignedTo) to.push(...(await emailsOf([ticket.assignedTo._id || ticket.assignedTo])));
  if (team?.notifyEmail) to.push(team.notifyEmail);
  if (ticket.priority === 'critical') {
    if (team) to.push(...(await emailsOf(team.leadIds)));
    to.push(...(await managerEmails()));
  }
  const list = unique(to);
  return list.length ? list : pipeline.supportTeamEmail;
}

/** Who hears about a spike: the matching team's leads and inbox; else everyone who manages alerts. */
async function alertRecipients(teamId) {
  const team = teamId ? await Team.findById(teamId) : null;
  const to = team ? [...(await emailsOf(team.leadIds)), team.notifyEmail] : [];
  if (!unique(to).length) {
    to.push(...(await User.find({ isActive: true })).filter((u) => u.can('alerts.manage')).map((u) => u.email));
  }
  const list = unique(to);
  return list.length ? list : pipeline.supportTeamEmail;
}

module.exports = { managerEmails, teamForCategory, pickAssignee, autoAssign, recordAssignment, escalationRecipients, alertRecipients, OPEN_STATUSES };
