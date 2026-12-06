import Logo from './Logo';

export default function FullScreenLoader({ label = 'Loading your workspace…' }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-space-lg bg-surface" role="status">
      <Logo className="h-10 w-10" />
      <div className="flex items-center gap-space-sm font-label-sm text-label-sm text-secondary">
        <span className="h-4 w-4 rounded-full border-2 border-secondary-container border-t-primary motion-safe:animate-spin" />
        {label}
      </div>
    </div>
  );
}
