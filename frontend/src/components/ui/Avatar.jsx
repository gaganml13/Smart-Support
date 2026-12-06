import { useState } from 'react';

// Photo (Google accounts) or initials, with a presence dot
const initials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?';

export default function Avatar({ name, src, online = true }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="relative shrink-0">
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-fixed font-label-sm text-label-sm font-semibold text-on-primary-fixed-variant ring-1 ring-transparent dark:bg-[#312e81] dark:text-[#e0e7ff] dark:ring-line-strong">
        {src && !broken ? (
          <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="h-full w-full rounded-full object-cover" />
        ) : (
          initials(name)
        )}
      </div>
      {online && (
        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-surface-container-lowest dark:bg-emerald-400" />
      )}
    </div>
  );
}
