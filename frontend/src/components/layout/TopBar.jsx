import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../ui/Icon';
import Avatar from '../ui/Avatar';
import { useAuth } from '../../auth/AuthContext';
import { useTheme } from '../../theme/ThemeContext';

const DAILY_TARGET = Number(import.meta.env.VITE_DAILY_RESOLVE_TARGET) || 25;
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function GlobalSearch() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('search') || '');
  const inputRef = useRef(null);

  // ⌘K / Ctrl+K focuses search from anywhere
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/inbox?search=${encodeURIComponent(q)}` : '/inbox');
  };

  return (
    <form onSubmit={submit} role="search" className="max-w-lg flex-1">
      <div className="relative flex items-center">
        <Icon name="search" className="pointer-events-none absolute left-3 text-secondary" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
          placeholder="Search tickets, customers, AI drafts..."
          aria-label="Search tickets"
          className="h-9 w-full rounded-lg border border-transparent bg-surface-container-low pl-9 pr-12 font-body-sm text-body-sm text-on-surface transition-all placeholder:text-secondary focus:bg-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-primary-container dark:border-line dark:focus:border-primary-container dark:focus:bg-[#1a2436] [&::-webkit-search-cancel-button]:hidden"
        />
        <span className="pointer-events-none absolute right-2 rounded bg-surface-container-highest px-1.5 py-0.5 font-mono text-[11px] leading-[14px] text-secondary dark:border dark:border-line-strong/60 dark:bg-[#1e293b]">
          {isMac ? '⌘K' : 'Ctrl K'}
        </span>
      </div>
    </form>
  );
}

// Light: compact "Night Shift" button. Dark: the "Night Shift Active" pill from the Nocturne screen.
function NightShiftToggle() {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Switch to day mode' : 'Switch to night shift (dark mode)';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={label}
      title={label}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-label-xs text-label-xs transition-colors ${
        isDark
          ? 'border-indigo-700/40 bg-indigo-950/60 text-indigo-300 hover:border-indigo-500/60'
          : 'border-line bg-surface-container-lowest text-on-surface-variant hover:border-line-strong hover:text-on-surface'
      }`}
    >
      {isDark ? <span className="text-sm leading-none">🌙</span> : <Icon name="dark_mode" size={16} />}
      <span className={`hidden font-medium sm:inline ${isDark ? 'text-slate-200' : ''}`}>
        {isDark ? 'Night Shift Active' : 'Night Shift'}
      </span>
      {isDark && <span className="hidden text-indigo-400/80 xl:inline">· Low Eye Strain Mode</span>}
    </button>
  );
}

function ResolvedToday({ count }) {
  return (
    <div
      className="hidden items-center gap-space-sm rounded-full bg-surface-container-low px-3 py-1.5 dark:border dark:border-line md:flex"
      title={`${count ?? 0} of ${DAILY_TARGET} tickets resolved today`}
    >
      {/* Live indicator ring, as in the designs */}
      <div className="h-4 w-4 rounded-full border-2 border-secondary-container border-t-primary motion-safe:animate-spin dark:border-line-strong dark:border-t-[#818cf8]" />
      <div className="tnum flex items-baseline gap-1 font-label-sm text-label-sm text-on-surface">
        <span className="font-semibold text-primary dark:text-[#818cf8]">
          {count ?? '–'} / {DAILY_TARGET}
        </span>
        <span className="text-secondary">resolved today</span>
      </div>
    </div>
  );
}

export default function TopBar({ summary, onMenu }) {
  const { user } = useAuth();
  return (
    <header className="fixed left-0 right-0 top-0 z-30 flex h-topbar items-center justify-between gap-space-md bg-surface-container-lowest/70 px-space-lg shadow-shell backdrop-blur-md dark:border-b dark:border-line dark:bg-surface-container-lowest/90 lg:left-sidebar">
      <button type="button" onClick={onMenu} className="btn-ghost -ml-2 px-2 lg:hidden" aria-label="Open navigation">
        <Icon name="menu" />
      </button>
      <GlobalSearch />
      <div className="flex items-center gap-space-md lg:gap-space-lg">
        <NightShiftToggle />
        <ResolvedToday count={summary?.resolvedToday} />
        <div className="flex items-center gap-space-sm pl-space-xs">
          <Avatar name={user?.name} src={user?.avatarUrl} />
          <div className="hidden flex-col text-left sm:flex">
            <span className="font-label-sm text-label-sm font-semibold leading-tight text-on-surface">{user?.name}</span>
            <span className="font-label-xs text-label-xs font-medium leading-tight text-secondary">
              {user?.role}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
