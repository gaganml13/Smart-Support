const User = require('../models/User');

// GET /api/users -> { users }
async function list(_req, res) {
  res.json({ users: await User.find().sort('name') });
}

module.exports = { list };
