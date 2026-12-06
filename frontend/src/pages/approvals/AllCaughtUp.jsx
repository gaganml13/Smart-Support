import { Link } from 'react-router-dom';
import Icon from '../../components/ui/Icon';

// Shield + laptop scene in theme colours (the mockup's raster art is a hotlinked image)
function Illustration() {
  return (
    <svg viewBox="0 0 560 420" className="h-auto w-full" role="img" aria-label="A verified shield above a tidy desk">
      <rect width="560" height="420" rx="20" className="fill-surface-container-low" />
      <ellipse cx="300" cy="250" rx="220" ry="150" className="fill-ai-container" opacity="0.7" />
      <path d="M100 110c18-20 50-18 58 4 8 20-14 40-36 40s-42-24-22-44z" className="fill-primary-fixed-dim" />
      {[
        [140, 80],
        [400, 70],
        [460, 160],
        [190, 200],
        [380, 190],
        [470, 250],
      ].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`} className="fill-primary-container" opacity="0.6" />
      ))}
      {/* shield */}
      <circle cx="280" cy="125" r="62" className="fill-success-container" />
      <path d="M280 72l42 16v34c0 30-19 52-42 62-23-10-42-32-42-62V88z" className="fill-success" />
      <path d="M280 84l32 12v26c0 23-14 40-32 48z" className="fill-on-success-container" opacity="0.25" />
      <path d="M262 124l13 13 25-27" fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" className="stroke-surface-container-lowest" />
      {/* desk */}
      <rect x="120" y="320" width="320" height="12" rx="6" className="fill-warning-container" />
      <rect x="150" y="332" width="8" height="60" className="fill-outline-variant" />
      <rect x="402" y="332" width="8" height="60" className="fill-outline-variant" />
      {/* laptop */}
      <path d="M215 250h130l-12 70H227z" className="fill-inverse-surface" />
      <rect x="228" y="260" width="104" height="44" rx="4" className="fill-surface-container-lowest" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle cx="240" cy={270 + i * 12} r="3" className="fill-success" />
          <rect x="248" y={268 + i * 12} width={60 - i * 12} height="4" rx="2" className="fill-outline-variant" />
        </g>
      ))}
      <rect x="200" y="316" width="170" height="6" rx="3" className="fill-outline" />
      {/* plant + mug */}
      <rect x="160" y="288" width="34" height="32" rx="6" className="fill-surface-container-lowest stroke-outline-variant" strokeWidth="2" />
      <path d="M177 288c-4-24-22-32-30-34 8 14 16 26 30 34zM177 288c4-26 18-36 26-38-4 16-12 30-26 38z" className="fill-success" />
      <rect x="380" y="294" width="26" height="26" rx="5" className="fill-primary-fixed-dim" />
    </svg>
  );
}

const Stat = ({ label, value, accent }) => (
  <div className="flex flex-col items-center gap-1 rounded-xl bg-surface-container-low px-space-lg py-space-md dark:border dark:border-line">
    <span className="font-label-sm text-label-sm text-secondary">{label}</span>
    <span className={`tnum font-headline-md text-headline-md ${accent ? 'text-on-success-container' : 'text-on-surface'}`}>{value}</span>
  </div>
);

export default function AllCaughtUp({ session }) {
  const fmtRate = session.uneditedRate == null ? '—' : `${Math.round(session.uneditedRate * 100)}%`;
  const fmtAvg = session.avgMs == null ? '—' : `${Math.round(session.avgMs / 1000)}s / card`;
  return (
    <div className="card flex flex-col items-center px-space-lg py-space-xl text-center">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl">
        <Illustration />
      </div>
      <span className="mt-space-xl inline-flex items-center gap-1.5 rounded-full bg-success-container px-3 py-1 font-label-sm text-label-sm font-semibold uppercase tracking-wider text-on-success-container">
        <span className="h-1.5 w-1.5 rounded-full bg-success" />
        Queue cleared
      </span>
      <h2 className="mt-space-sm font-headline-xl text-headline-xl text-on-surface">All caught up! ✨</h2>
      <p className="mt-space-sm max-w-lg font-body-lg text-body-lg text-secondary">
        Every AI draft has been reviewed. New drafts land here when the AI isn’t confident enough to send on its own.
      </p>
      <div className="mt-space-xl grid w-full max-w-2xl grid-cols-1 gap-space-md sm:grid-cols-3">
        <Stat label="Reviewed this shift" value={session.reviewed} />
        <Stat label="Sent without edits" value={fmtRate} accent />
        <Stat label="Avg review time" value={fmtAvg} />
      </div>
      <div className="mt-space-xl flex flex-wrap justify-center gap-space-sm">
        <Link to="/inbox" className="btn-primary h-11 px-6">
          Go to Inbox
          <Icon name="arrow_forward" size={18} />
        </Link>
        <Link to="/inbox?status=closed&sort=newest" className="btn h-11 bg-surface-container-high px-5 text-on-surface hover:bg-surface-container-highest">
          <Icon name="history" size={18} />
          View Resolved Tickets
        </Link>
      </div>
    </div>
  );
}
