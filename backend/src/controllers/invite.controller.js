const invites = require('../services/invite.service');

// POST /api/invites { email, role } -> { invite, link, emailSent }
async function create(req, res) {
  res.status(201).json(await invites.createInvite(req.body, req.user));
}

// GET /api/invites -> { invites } (unused: pending and expired)
async function list(_req, res) {
  res.json({ invites: await invites.listInvites() });
}

// DELETE /api/invites/:id
async function revoke(req, res) {
  await invites.revokeInvite(req.params.id);
  res.status(204).end();
}

module.exports = { create, list, revoke };
