import { useId, useState } from 'react';

/**
 * Tiny trend line with an area fill and a hover readout.
 * @param {{points: {label: string, value: number}[], color: string, width?: number, height?: number, unit?: string, ariaLabel?: string}} props
 * `color` is a CSS colour (e.g. 'rgb(var(--color-critical))').
 */
export default function Sparkline({ points, color, width = 160, height = 40, unit = '', ariaLabel }) {
  const [hover, setHover] = useState(null);
  const gradId = useId();
  if (!points?.length) return null;

  const pad = 3;
  const max = Math.max(1, ...points.map((p) => p.value));
  const stepX = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
  const x = (i) => pad + i * stepX;
  const y = (v) => height - pad - (v / max) * (height - pad * 2);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${height} L${x(0).toFixed(1)} ${height} Z`;
  const last = points.length - 1;
  const active = hover ?? last;

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = ((e.clientX - rect.left) / rect.width) * width;
    setHover(Math.max(0, Math.min(last, Math.round((rel - pad) / (stepX || 1)))));
  };

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        className="block overflow-visible"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradId})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {hover != null && (
          <line x1={x(hover)} x2={x(hover)} y1={0} y2={height} className="stroke-outline-variant" strokeDasharray="2 2" />
        )}
        <circle cx={x(active)} cy={y(points[active].value)} r="3.5" fill={color} className="stroke-surface-container-lowest" strokeWidth="2" />
      </svg>
      {hover != null && (
        <div
          className="pointer-events-none absolute -top-8 z-10 whitespace-nowrap rounded-md bg-inverse-surface px-2 py-1 font-label-sm text-label-sm text-inverse-on-surface shadow-overlay"
          style={{ left: `${(x(hover) / width) * 100}%`, transform: 'translateX(-50%)' }}
        >
          <span className="tnum font-semibold">
            {points[hover].value}
            {unit}
          </span>{' '}
          · {points[hover].label}
        </div>
      )}
    </div>
  );
}
