import { NavLink } from 'react-router-dom';
import Icon from '../ui/Icon';
import Logo from '../ui/Logo';
import { useAuth } from '../../auth/AuthContext';
import { NAV_SECTIONS, canSee } from '../../config/navigation';

// Badge colours per queue, inactive state (from the screens)
const BADGE_TONES = {
  primary:
    'bg-secondary-container text-on-secondary-container dark:font-semibold',
  neutral:
    'bg-surface-container-high text-on-surface-variant dark:bg-secondary-container dark:border dark:border-line-strong/60 dark:text-on-secondary-container',
  error:
    'bg-error-container text-on-error-container dark:border dark:border-critical-line/40 dark:font-semibold',
};
const ACTIVE_BADGE = 'bg-secondary-container text-on-secondary-container dark:bg-[#3730a3]/80 dark:text-[#e0e7ff] font-semibold';

function NavItem({ item, count }) {
  const isError = item.tone === 'error';
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        `group flex items-center justify-between rounded-lg px-space-sm py-2 transition-colors ${
          isActive
            ? 'bg-primary-container font-medium text-on-primary shadow-sm dark:shadow-[#4f46e5]/30'
            : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface dark:text-secondary dark:hover:bg-[#1e293b]/60 dark:hover:text-on-surface'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <div className="flex min-w-0 items-center gap-space-sm">
            <Icon
              name={item.icon}
              className={`transition-colors ${
                isActive
                  ? 'text-on-primary'
                  : isError
                    ? 'text-secondary group-hover:text-on-surface dark:text-critical dark:group-hover:text-on-critical-container'
                    : 'text-secondary group-hover:text-on-surface'
              }`}
            />
            <span className="truncate font-label-md text-label-md">{item.label}</span>
          </div>
          {count > 0 && (
            <span
              className={`tnum rounded-full px-1.5 py-0.5 font-label-xs text-label-xs ${
                isActive ? ACTIVE_BADGE : BADGE_TONES[item.tone]
              }`}
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

export default function Sidebar({ summary, open, onClose }) {
  const { user, logout, can } = useAuth();

  return (
    <>
      {/* Scrim for the off-canvas drawer below lg */}
      <div
        className={`fixed inset-0 z-40 bg-[#0f172a]/20 backdrop-blur-[2px] transition-opacity lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`fixed bottom-0 left-0 top-0 z-50 flex w-sidebar flex-col shadow-shell backdrop-blur-md transition-transform dark:border-r dark:border-line lg:translate-x-0 lg:bg-surface-container-lowest/80 dark:lg:bg-surface-container-lowest/95 ${
          // Translucent rail on desktop (as designed); opaque drawer over content below lg
          open ? 'translate-x-0 bg-surface-container-lowest shadow-overlay' : '-translate-x-full bg-surface-container-lowest'
        }`}
        aria-label="Main navigation"
      >
        {/* Brand */}
        <div className="flex h-topbar items-center justify-between px-space-lg dark:border-b dark:border-line/80">
          <div className="flex min-w-0 items-center gap-space-sm">
            <Logo className="h-8 w-8 shrink-0" />
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-headline-sm text-headline-sm tracking-tight text-on-surface">SupportIQ</span>
              <span className="truncate font-label-xs text-label-xs text-secondary">AI Workspace</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-secondary-container px-1.5 py-0.5 font-label-xs text-label-xs font-semibold text-on-secondary-container dark:gap-1.5 dark:border dark:border-emerald-800/60 dark:bg-emerald-950/70 dark:px-2 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-primary motion-safe:animate-pulse dark:bg-emerald-400" />
            AI
          </span>
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto px-space-sm py-space-sm">
          {NAV_SECTIONS.map((section, i) => {
            const items = section.items.filter((item) => canSee(item, can));
            if (!items.length) return null;
            return (
              <div key={section.label} className={i > 0 ? 'mt-space-md' : ''}>
                <div className="px-space-sm py-space-xs font-label-xs text-label-xs uppercase tracking-wider text-secondary">
                  {section.label}
                </div>
                <nav className="flex flex-col gap-0.5 dark:gap-1" onClick={onClose}>
                  {items.map((item) => (
                    <NavItem key={item.to} item={item} count={item.badge ? summary?.[item.badge] : 0} />
                  ))}
                </nav>
              </div>
            );
          })}
        </div>

        {/* Footer: presence, help, sign out */}
        <div className="flex flex-col gap-space-xs bg-surface-container-low/50 p-space-sm dark:border-t dark:border-line dark:bg-[#0d121c]/90">
          <div className="flex items-center justify-between rounded-lg bg-surface-container-lowest px-space-sm py-1.5 shadow-[0_1px_4px_rgba(0,0,0,0.02)] dark:border dark:border-line dark:bg-[#151d2a]">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400 dark:shadow-[0_0_6px_rgba(52,211,153,0.6)]" />
              <span className="font-label-sm text-label-sm text-on-surface">Online, ready</span>
            </div>
            <span className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[11px] leading-[14px] text-secondary dark:border dark:border-line-strong/60">
              ⌘K
            </span>
          </div>
          <div className="flex items-center justify-between px-space-sm pt-1">
            <a
              href="mailto:?subject=SupportIQ%20help"
              className="inline-flex items-center gap-1.5 font-label-xs text-label-xs text-secondary transition-colors hover:text-on-surface"
            >
              <Icon name="help_outline" size={16} />
              Help
            </a>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 font-label-xs text-label-xs text-secondary transition-colors hover:text-error dark:hover:text-critical"
            >
              <Icon name="logout" size={16} />
              Sign out
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
