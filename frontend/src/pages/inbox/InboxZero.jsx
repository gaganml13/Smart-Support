import Icon from '../../components/ui/Icon';

// Calm desk scene: laptop with a check, mug, plant, confetti. Theme-token colours, so it
// works in light and dark (the mockup's raster illustration is a hotlinked image).
function Illustration() {
  return (
    <svg viewBox="0 0 640 300" className="h-auto w-full" role="img" aria-label="An empty inbox on a tidy desk">
      <rect width="640" height="300" rx="16" className="fill-surface-container-low" />
      <circle cx="520" cy="70" r="46" className="fill-warning-container" />
      <rect x="70" y="40" width="120" height="150" rx="60" className="fill-surface-container" />
      {/* confetti */}
      {[
        [210, 60, 'fill-primary-container', 0],
        [250, 40, 'fill-warning', 30],
        [400, 52, 'fill-success', -20],
        [440, 90, 'fill-critical', 45],
        [190, 110, 'fill-success', 15],
        [460, 40, 'fill-primary-container', -35],
        [360, 30, 'fill-tertiary-fixed-dim', 60],
      ].map(([x, y, c, r]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="10" height="5" rx="2" className={c} transform={`rotate(${r} ${x} ${y})`} />
      ))}
      {/* desk */}
      <rect x="60" y="236" width="520" height="12" rx="6" className="fill-outline-variant" />
      <rect x="100" y="248" width="10" height="52" className="fill-outline-variant" />
      <rect x="530" y="248" width="10" height="52" className="fill-outline-variant" />
      {/* laptop */}
      <rect x="230" y="110" width="180" height="118" rx="10" className="fill-surface-container-highest" />
      <rect x="240" y="120" width="160" height="98" rx="6" className="fill-surface-container-lowest" />
      <circle cx="320" cy="162" r="26" className="fill-success-container" />
      <path d="M307 162l9 9 18-19" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="stroke-success" />
      <rect x="200" y="226" width="240" height="10" rx="5" className="fill-outline" />
      {/* mug */}
      <rect x="455" y="200" width="34" height="36" rx="6" className="fill-primary-fixed-dim" />
      <path d="M489 208h6a8 8 0 010 16h-6" fill="none" strokeWidth="4" className="stroke-primary-fixed-dim" />
      <path d="M465 190c0-8 8-8 8-16M477 190c0-8 8-8 8-16" fill="none" strokeWidth="3" strokeLinecap="round" className="stroke-outline-variant" />
      {/* plant */}
      <rect x="128" y="196" width="40" height="40" rx="6" className="fill-warning-container" />
      <path d="M148 196c-2-30-26-40-34-44 10 16 18 30 34 44zM148 196c2-34 22-48 32-52-6 20-14 36-32 52zM148 196c0-24 0-40 0-56" fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-success" />
      {/* inbox tray */}
      <rect x="290" y="56" width="60" height="34" rx="6" className="fill-ai-container stroke-ai-line" strokeWidth="2" />
      <path d="M290 74h18l6 8h12l6-8h18" fill="none" strokeWidth="2" className="stroke-primary-container" />
    </svg>
  );
}

export default function InboxZero({ resolvedToday, onViewResolved, onCheckStatus }) {
  return (
    <div className="card flex flex-col items-center px-space-lg py-space-xl text-center">
      <div className="w-full max-w-2xl overflow-hidden rounded-xl">
        <Illustration />
      </div>
      <h2 className="mt-space-xl font-headline-lg text-headline-lg text-on-surface">Inbox zero 🎉 Great work today!</h2>
      <p className="mt-space-sm max-w-lg font-body-lg text-body-lg text-secondary">
        There are no open tickets. AI triage keeps watching the incoming queues and new requests will show up here.
      </p>
      <div className="mt-space-xl flex flex-wrap justify-center gap-space-sm">
        <button type="button" onClick={onViewResolved} className="btn h-10 bg-surface-container-low text-on-surface hover:bg-surface-container-high">
          <Icon name="history" size={18} className="text-primary" />
          View Resolved Tickets
        </button>
        <button type="button" onClick={onCheckStatus} className="btn h-10 bg-surface-container-low text-on-surface hover:bg-surface-container-high">
          <Icon name="check_circle" size={18} className="text-secondary" />
          Check System Status
        </button>
      </div>
      {resolvedToday > 0 && (
        <div className="mt-space-xl inline-flex items-center gap-space-sm rounded-full border border-success-line bg-success-container px-space-lg py-1.5 font-body-sm text-body-sm text-on-success-container">
          <Icon name="bolt" size={16} className="text-warning" />
          <span className="font-semibold">Shift highlights:</span>
          {resolvedToday} {resolvedToday === 1 ? 'ticket' : 'tickets'} resolved today
        </div>
      )}
    </div>
  );
}

export function NoMatches({ onClear }) {
  return (
    <div className="card flex flex-col items-center gap-space-md px-space-lg py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface-container text-secondary">
        <Icon name="filter_alt_off" size={24} />
      </div>
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">No tickets match these filters</h2>
        <p className="mt-1 font-body-md text-body-md text-secondary">Try a different search or clear the filters.</p>
      </div>
      <button type="button" onClick={onClear} className="btn-secondary">
        Clear filters
      </button>
    </div>
  );
}
