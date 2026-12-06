import { useCallback, useEffect, useState } from 'react';
import { ticketsApi } from '../lib/api';

const REFRESH_MS = 60_000;

/**
 * Queue counts for the sidebar badges and the "resolved today" counter.
 * Refreshes every minute and when the tab becomes visible again.
 * @returns {{summary: {new:number, pending_approval:number, escalated:number, resolvedToday:number} | null, error: Error | null, reload: () => void}}
 */
export default function useTicketSummary() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  const reload = useCallback(() => {
    ticketsApi
      .summary()
      .then((s) => {
        setSummary(s);
        setError(null);
      })
      .catch(setError);
  }, []);

  useEffect(() => {
    reload();
    const timer = setInterval(() => document.visibilityState === 'visible' && reload(), REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  return { summary, error, reload };
}
