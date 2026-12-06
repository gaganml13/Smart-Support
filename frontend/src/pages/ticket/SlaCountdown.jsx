import { useEffect, useState } from 'react';
import Icon from '../../components/ui/Icon';
import { isClosed, shortDuration } from '../../lib/tickets';

const pad = (n) => String(n).padStart(2, '0');

// mm:ss under an hour so the last stretch visibly ticks, "3h 10m" otherwise
function format(ms) {
  const abs = Math.abs(ms);
  if (abs < 3_600_000) {
    const s = Math.floor(abs / 1000);
    return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  }
  return shortDuration(abs);
}

/** Live SLA pill for the ticket header. */
export default function SlaCountdown({ ticket }) {
  const due = ticket.slaDueAt ? new Date(ticket.slaDueAt).getTime() : null;
  const closed = isClosed(ticket);
  const [now, setNow] = useState(() => Date.now());
  const left = due ? due - now : null;
  const lastHour = left != null && left < 3_600_000;

  useEffect(() => {
    if (!due || closed) return undefined;
    // Tick every second inside the last hour, otherwise every 30s
    const t = setInterval(() => setNow(Date.now()), lastHour ? 1000 : 30_000);
    return () => clearInterval(t);
  }, [due, closed, lastHour]);

  const pill = 'tnum inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-label-xs text-label-xs font-semibold';

  if (closed) {
    const met = due && ticket.resolvedAt && new Date(ticket.resolvedAt).getTime() <= due;
    return (
      <span className={`${pill} ${met ? 'bg-success-container text-on-success-container' : 'bg-surface-container-high text-on-surface-variant'}`}>
        <Icon name={met ? 'verified' : 'timer_off'} size={13} />
        {met ? 'SLA met' : due ? 'Resolved after SLA' : 'Resolved'}
      </span>
    );
  }
  if (left == null) return null;

  if (left <= 0) {
    return (
      <span className={`${pill} bg-error-container text-on-error-container`} role="timer" aria-live="off">
        <Icon name="timer" size={13} />
        SLA breached · {format(left)} overdue
      </span>
    );
  }
  if (left < 3_600_000) {
    return (
      <span className={`${pill} bg-error-container text-on-error-container motion-safe:animate-pulse`} role="timer" aria-live="off">
        <Icon name="timer" size={13} />
        {format(left)} SLA breach risk
      </span>
    );
  }
  if (left < 4 * 3_600_000) {
    return (
      <span className={`${pill} bg-warning-container text-on-warning-container`} role="timer">
        <Icon name="timer" size={13} />
        {format(left)} until SLA
      </span>
    );
  }
  return (
    <span className={`${pill} bg-surface-container-high text-on-surface-variant`} role="timer">
      <Icon name="timer" size={13} />
      SLA in {format(left)}
    </span>
  );
}
