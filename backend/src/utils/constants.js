// Shared enums so models, validation and the ML service stay in sync
const SOURCES = ['email', 'feedback'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const SENTIMENTS = ['positive', 'neutral', 'negative'];
const TICKET_STATUSES = ['new', 'auto_resolved', 'pending_approval', 'escalated', 'resolved'];
const CATEGORIES = ['billing', 'technical', 'account', 'shipping', 'refund', 'feature_request', 'general'];

const ALERT_SEVERITIES = ['low', 'medium', 'high', 'critical'];
const ALERT_STATUSES = ['active', 'incident', 'dismissed', 'resolved'];
// Alerts still being worked on; a new spike in the same cluster updates these instead of creating one
const OPEN_ALERT_STATUSES = ['active', 'incident'];
const REPORT_TYPES = ['weekly', 'monthly', 'on_demand'];

// SLA window per priority, in hours
const SLA_HOURS = { critical: 1, high: 4, medium: 24, low: 48 };

// Statuses that stop the SLA clock
const CLOSED_STATUSES = ['auto_resolved', 'resolved'];

module.exports = {
  SOURCES,
  PRIORITIES,
  SENTIMENTS,
  TICKET_STATUSES,
  CATEGORIES,
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  OPEN_ALERT_STATUSES,
  REPORT_TYPES,
  SLA_HOURS,
  CLOSED_STATUSES,
};
