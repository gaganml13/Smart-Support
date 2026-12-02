// Shared enums so models, validation and the ML service stay in sync
const SOURCES = ['email', 'feedback'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const SENTIMENTS = ['positive', 'neutral', 'negative'];
const TICKET_STATUSES = ['new', 'auto_resolved', 'pending_approval', 'escalated', 'resolved'];
const CATEGORIES = ['billing', 'technical', 'account', 'shipping', 'refund', 'feature_request', 'general'];
const ROLES = ['agent', 'lead', 'manager'];

const ALERT_SEVERITIES = ['low', 'medium', 'high', 'critical'];
const ALERT_STATUSES = ['active', 'incident', 'dismissed', 'resolved'];
const REPORT_TYPES = ['weekly', 'monthly'];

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
  ROLES,
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  REPORT_TYPES,
  SLA_HOURS,
  CLOSED_STATUSES,
};
