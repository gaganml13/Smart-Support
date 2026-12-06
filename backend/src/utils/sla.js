const settings = require('../services/settings.service');

// SLA due date = start time + the priority's window (Settings > Automation)
function computeSlaDueAt(priority, from = new Date()) {
  const hours = settings.current().slaHours[priority];
  if (!hours) return undefined;
  return new Date(new Date(from).getTime() + hours * 60 * 60 * 1000);
}

module.exports = { computeSlaDueAt };
