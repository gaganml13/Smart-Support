import { useTheme } from '../../theme/ThemeContext';
import Icon from '../ui/Icon';
import Logo from '../ui/Logo';

/** Centred logo, title and theme toggle shared by the sign-in and sign-up screens. */
export default function AuthLayout({ title, children }) {
  const { isDark, toggleTheme } = useTheme();
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-surface px-margin py-12">
      <button
        type="button"
        onClick={toggleTheme}
        className="btn-ghost absolute right-margin top-margin px-2"
        aria-label={isDark ? 'Switch to day mode' : 'Switch to night shift (dark mode)'}
      >
        <Icon name={isDark ? 'light_mode' : 'dark_mode'} />
      </button>

      <div className="w-full max-w-sm">
        <div className="mb-space-xl flex flex-col items-center gap-space-md text-center">
          <Logo className="h-11 w-11" />
          <div>
            <h1 className="font-headline-lg text-headline-lg text-on-surface">{title}</h1>
            <p className="mt-1 font-body-sm text-body-sm text-secondary">AI Workspace for support teams</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
