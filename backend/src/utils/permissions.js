// Permission keys and the built-in roles. Routes check permissions, never role names.
const PERMISSIONS = [
  { key: 'tickets.view_all', label: 'View all tickets', description: 'See every team’s tickets' },
  { key: 'tickets.view_team', label: 'View team tickets', description: 'See tickets of the teams they belong to, and tickets assigned to them' },
  { key: 'tickets.reply', label: 'Reply to tickets', description: 'Write replies, escalate, correct categories, assign to themselves' },
  { key: 'tickets.approve', label: 'Approve AI drafts', description: 'Send or reject AI reply drafts' },
  { key: 'tickets.assign', label: 'Assign tickets', description: 'Assign tickets to anyone' },
  { key: 'alerts.manage', label: 'Manage spike alerts', description: 'Change alert status and send bulk replies' },
  { key: 'analytics.view', label: 'View analytics', description: 'Open the analytics dashboard' },
  { key: 'reports.view', label: 'View reports', description: 'Open, generate and download reports' },
  { key: 'settings.manage', label: 'Manage settings', description: 'Teams, automation and the knowledge base' },
  { key: 'users.manage', label: 'Manage users and roles', description: 'Invite, edit and deactivate users; create roles' },
];

const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

const keys = (...list) => list;

// System roles can't be edited or deleted. Admin always has every permission, including future ones.
const SYSTEM_ROLES = [
  { name: 'Admin', description: 'Everything, always', permissions: PERMISSION_KEYS },
  { name: 'Manager', description: 'Runs the workspace', permissions: PERMISSION_KEYS },
  {
    name: 'Team Lead',
    description: 'Leads a team: assigns work, handles alerts, sees analytics',
    permissions: keys('tickets.view_team', 'tickets.reply', 'tickets.approve', 'tickets.assign', 'alerts.manage', 'analytics.view', 'reports.view'),
  },
  { name: 'Agent', description: 'Works tickets of their team', permissions: keys('tickets.view_team', 'tickets.reply', 'tickets.approve') },
  { name: 'Viewer', description: 'Read only', permissions: keys('tickets.view_all', 'analytics.view', 'reports.view') },
];

// Before roles were configurable, users had one of these
const LEGACY_ROLE_NAMES = { agent: 'Agent', lead: 'Team Lead', manager: 'Manager' };

module.exports = { PERMISSIONS, PERMISSION_KEYS, SYSTEM_ROLES, LEGACY_ROLE_NAMES };
