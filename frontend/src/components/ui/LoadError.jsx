import Icon from './Icon';

/** Inline "this part failed to load" message with a retry. */
export default function LoadError({ message, onRetry, className = '' }) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-space-sm rounded-lg border border-critical-line bg-critical-container px-space-md py-space-sm text-on-critical-container ${className}`}
    >
      <span className="flex items-center gap-space-sm font-body-sm text-body-sm">
        <Icon name="cloud_off" size={16} />
        {message}
      </span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-ghost h-8 text-on-critical-container">
          Retry
        </button>
      )}
    </div>
  );
}
