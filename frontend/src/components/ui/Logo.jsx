// SupportIQ mark: indigo tile with an "S" stroke and AI spark (same as public/favicon.svg)
export default function Logo({ className = 'h-8 w-8' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} role="img" aria-label="SupportIQ">
      <rect width="32" height="32" rx="8" className="fill-primary-container" />
      <path
        d="M10 20.5c1.4 1.2 3.4 1.9 5.6 1.9 3 0 5-1.5 5-3.7 0-2.1-1.5-3-4.6-3.7-2.4-.5-3.2-1-3.2-2 0-1 1-1.7 2.6-1.7 1.4 0 2.7.5 3.7 1.3"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="23" cy="9" r="2" fill="#c3c0ff" />
    </svg>
  );
}
