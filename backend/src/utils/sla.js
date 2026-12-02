const { SLA_HOURS } = require('./constants');

// SLA due date = start time + priority window
function computeSlaDueAt(priority, from = new Date()) {
  const hours = SLA_HOURS[priority];
  if (!hours) return undefined;
  return new Date(new Date(from).getTime() + hours * 60 * 60 * 1000);
}

module.exports = { computeSlaDueAt };
