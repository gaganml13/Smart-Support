import { useEffect, useState } from 'react';

/** Current time, refreshed every `ms` (for live countdowns and "x ago" labels). */
export default function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
