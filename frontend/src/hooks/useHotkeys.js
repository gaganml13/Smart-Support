import { useEffect, useLayoutEffect, useRef } from 'react';

const isTyping = (el) =>
  el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/**
 * Single-key shortcuts like J / K / Enter / Esc.
 * Keys are KeyboardEvent.key values ('j', 'Enter', 'Escape', '/'). They are ignored while
 * the user types in a field, unless the handler is registered with `{ allowInInput: true }`
 * (e.g. Escape to leave a text box). Modifier combos (Ctrl/Cmd/Alt) are never captured.
 * @param {Record<string, ((e: KeyboardEvent) => void) | {handler: Function, allowInInput?: boolean}>} map
 */
export default function useHotkeys(map, enabled = true) {
  const ref = useRef(map);
  useLayoutEffect(() => {
    ref.current = map;
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const entry = ref.current[e.key] ?? ref.current[e.key.toLowerCase()];
      if (!entry) return;
      const { handler, allowInInput } = typeof entry === 'function' ? { handler: entry } : entry;
      if (isTyping(document.activeElement) && !allowInInput) return;
      // Don't hijack Enter/Space on buttons and links that have focus
      if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.closest?.('button, a, [role="option"]')) return;
      // An open menu handles its own keys (including Escape)
      if (document.querySelector('[data-menu-open="true"]')) return;
      e.preventDefault();
      handler(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
