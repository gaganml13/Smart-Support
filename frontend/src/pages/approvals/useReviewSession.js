import { useCallback, useState } from 'react';

// Review stats for today's shift in this browser tab: drives "X of Y reviewed", the
// edit rate and average review time. Kept in sessionStorage so it survives navigation.
const key = () => `siq-review-${new Date().toISOString().slice(0, 10)}`;
const EMPTY = { approved: 0, edited: 0, rejected: 0, totalMs: 0 };

function read() {
  try {
    return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(key()) || '{}') };
  } catch {
    return { ...EMPTY };
  }
}

export default function useReviewSession() {
  const [stats, setStats] = useState(read);

  /** delta like { approved: 1, totalMs: 12000 }; negative values undo a record */
  const record = useCallback((delta) => {
    setStats((s) => {
      const next = { ...s };
      for (const [k, v] of Object.entries(delta)) next[k] = Math.max(0, (next[k] || 0) + v);
      try {
        sessionStorage.setItem(key(), JSON.stringify(next));
      } catch {
        // storage blocked: stats still work for this page view
      }
      return next;
    });
  }, []);

  const reviewed = stats.approved + stats.edited + stats.rejected;
  const sent = stats.approved + stats.edited;
  return {
    ...stats,
    reviewed,
    record,
    /** share of sent drafts that went out without edits */
    uneditedRate: sent ? stats.approved / sent : null,
    avgMs: reviewed ? stats.totalMs / reviewed : null,
  };
}
