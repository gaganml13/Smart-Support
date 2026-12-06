import { Link, Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import Icon from '../../components/ui/Icon';
import PageHeader from '../../components/ui/PageHeader';
import ProfileTab from './ProfileTab';
import UsersTab from './UsersTab';
import TeamsTab from './TeamsTab';
import RolesTab from './RolesTab';
import AutomationTab from './AutomationTab';
import KnowledgeTab from './KnowledgeTab';

// perms: the tab is shown to users holding ANY of them (none = everyone)
const TABS = [
  { key: 'profile', label: 'Profile', icon: 'person', Component: ProfileTab },
  { key: 'users', label: 'Team & Users', icon: 'group', perms: ['users.manage'], Component: UsersTab },
  { key: 'teams', label: 'Teams', icon: 'groups', perms: ['settings.manage'], Component: TeamsTab },
  { key: 'roles', label: 'Roles', icon: 'admin_panel_settings', perms: ['users.manage', 'settings.manage'], Component: RolesTab },
  { key: 'automation', label: 'Automation', icon: 'bolt', perms: ['settings.manage'], Component: AutomationTab },
  { key: 'knowledge', label: 'Knowledge base', icon: 'menu_book', perms: ['settings.manage'], Component: KnowledgeTab },
];

export default function SettingsPage() {
  const { can } = useAuth();
  const { tab } = useParams();
  const visible = TABS.filter((t) => !t.perms || can(...t.perms));
  const active = visible.find((t) => t.key === tab);
  if (!active) return <Navigate to={`/settings/${visible[0].key}`} replace />;
  const { Component } = active;

  return (
    <div className="flex flex-col gap-space-lg px-space-xl pb-space-xl pt-space-lg">
      <PageHeader title="Settings" meta="Workspace" />
      <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="Settings sections">
        {visible.map((t) => (
          <Link
            key={t.key}
            to={`/settings/${t.key}`}
            aria-current={t.key === active.key ? 'page' : undefined}
            className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-space-md py-space-sm font-label-md text-label-md transition-colors ${
              t.key === active.key ? 'border-primary-container text-on-surface' : 'border-transparent text-secondary hover:text-on-surface'
            }`}
          >
            <Icon name={t.icon} size={18} />
            {t.label}
          </Link>
        ))}
      </nav>
      <Component />
    </div>
  );
}
