const { parseRange, computeAnalytics } = require('../services/analytics.service');

// GET /api/analytics?from=&to=&tz=
async function get(req, res) {
  res.json(await computeAnalytics(parseRange(req.query)));
}

module.exports = { get };
