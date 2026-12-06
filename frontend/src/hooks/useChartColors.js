import { useMemo, useSyncExternalStore } from 'react';

const TOKENS = [
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-other',
  'primary-container',
  'success',
  'critical',
  'warning',
  'line',
  'outline',
  'secondary',
  'on-surface',
  'surface-container-lowest',
];

// The theme is the `.dark` class on <html>; watch it directly so colours are read after the
// class has changed (ThemeProvider sets it in an effect, after children render).
const subscribe = (cb) => {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => obs.disconnect();
};
const isDark = () => document.documentElement.classList.contains('dark');

/**
 * Resolved theme colours for SVG charts (Recharts takes colour strings, not classes).
 * @returns {Record<string, string>} token -> 'rgb(r g b)'
 */
export default function useChartColors() {
  const dark = useSyncExternalStore(subscribe, isDark);
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    const colors = Object.fromEntries(TOKENS.map((t) => [t, `rgb(${css.getPropertyValue(`--color-${t}`).trim()})`]));
    colors.dark = dark;
    return colors;
  }, [dark]);
}
