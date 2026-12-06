import Icon from './Icon';

/** "↑ +10.3%" chip; green when the move is good, red when bad, grey when neutral. */
export default function DeltaChip({ delta, goodWhen = 'up' }) {
  const up = delta >= 0;
  const good = goodWhen === 'neutral' ? null : (goodWhen === 'up') === up;
  const tone =
    good == null
      ? 'bg-surface-container-high text-on-surface-variant'
      : good
        ? 'bg-success-container text-on-success-container'
        : 'bg-critical-container text-on-critical-container';
  return (
    <span className={`tnum inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 font-label-sm text-label-sm font-semibold ${tone}`}>
      <Icon name={up ? 'arrow_upward' : 'arrow_downward'} size={13} />
      {up ? '+' : ''}
      {(delta * 100).toFixed(1)}%
    </span>
  );
}
