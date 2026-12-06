// Sidebar structure. `perms` limits an item (and its route) to users holding ANY of those
// permissions; omitted = everyone. `badge` is a key of GET /tickets/summary.
export const TICKET_VIEW = ['tickets.view_all', 'tickets.view_team'];

export const NAV_SECTIONS = [
  {
    label: 'Views & Queues',
    items: [
      { to: '/inbox', label: 'Inbox', icon: 'inbox', badge: 'new', tone: 'primary', perms: TICKET_VIEW },
      { to: '/approvals', label: 'Approval Queue', icon: 'rule', badge: 'pending_approval', tone: 'neutral', perms: ['tickets.approve'] },
      { to: '/escalated', label: 'Escalated', icon: 'priority_high', badge: 'escalated', tone: 'error', perms: TICKET_VIEW },
      { to: '/alerts', label: 'Alerts', icon: 'notifications_active', perms: [...TICKET_VIEW, 'alerts.manage'] },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/analytics', label: 'Analytics', icon: 'insights', perms: ['analytics.view'] },
      { to: '/reports', label: 'Reports', icon: 'bar_chart', perms: ['reports.view'] },
      { to: '/settings', label: 'Settings', icon: 'settings' },
    ],
  },
];

export const canSee = (item, can) => !item.perms || can(...item.perms);
