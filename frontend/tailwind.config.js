// SupportIQ design system, extracted from design/stitch_supportiq_agent_dashboard:
//   light = "Modern Focus"        (supportiq_modern_focus/DESIGN.md + the rendered screens)
//   dark  = "Nocturne Operational Console" (nocturne_operational_console/DESIGN.md +
//           inbox_ticket_queue_ai_triage_2, the one screen rendered in that theme)
//
// Every colour, font family and shadow is a CSS variable, so components use one set of
// class names (bg-surface-container-lowest, text-primary, shadow-card...) and the
// `.dark` class on <html> swaps the values. Dark values keep the light theme's pairings
// (e.g. text-on-primary on bg-primary-container is white-on-indigo in both themes).
import plugin from 'tailwindcss/plugin';

const light = {
  // Material-style tokens, verbatim from Modern Focus
  surface: '#f7f9fb',
  'surface-dim': '#d8dadc',
  'surface-bright': '#f7f9fb',
  'surface-container-lowest': '#ffffff',
  'surface-container-low': '#f2f4f6',
  'surface-container': '#eceef0',
  'surface-container-high': '#e6e8ea',
  'surface-container-highest': '#e0e3e5',
  'on-surface': '#191c1e',
  'on-surface-variant': '#464555',
  'inverse-surface': '#2d3133',
  'inverse-on-surface': '#eff1f3',
  outline: '#777587',
  'outline-variant': '#c7c4d8',
  'surface-tint': '#4d44e3',
  primary: '#3525cd',
  'on-primary': '#ffffff',
  'primary-container': '#4f46e5',
  'on-primary-container': '#dad7ff',
  'inverse-primary': '#c3c0ff',
  secondary: '#505f76',
  'on-secondary': '#ffffff',
  'secondary-container': '#d0e1fb',
  'on-secondary-container': '#54647a',
  tertiary: '#434853',
  'on-tertiary': '#ffffff',
  'tertiary-container': '#5b606b',
  'on-tertiary-container': '#d7dbe8',
  error: '#ba1a1a',
  'on-error': '#ffffff',
  'error-container': '#ffdad6',
  'on-error-container': '#93000a',
  'primary-fixed': '#e2dfff',
  'primary-fixed-dim': '#c3c0ff',
  'on-primary-fixed': '#0f0069',
  'on-primary-fixed-variant': '#3323cc',
  'secondary-fixed': '#d3e4fe',
  'secondary-fixed-dim': '#b7c8e1',
  'on-secondary-fixed': '#0b1c30',
  'on-secondary-fixed-variant': '#38485d',
  'tertiary-fixed': '#dee2ef',
  'tertiary-fixed-dim': '#c2c6d3',
  'on-tertiary-fixed': '#171c25',
  'on-tertiary-fixed-variant': '#424751',
  background: '#f7f9fb',
  'on-background': '#191c1e',
  'surface-variant': '#e0e3e5',

  // Structural borders and functional semantics (DESIGN.md "Colors" / "Chips & Status Badges")
  line: '#e2e8f0',
  'line-strong': '#cbd5e1',
  'line-subtle': '#f1f5f9',
  muted: '#94a3b8',
  success: '#10b981',
  'success-container': '#ecfdf5',
  'on-success-container': '#047857',
  'success-line': '#a7f3d0',
  warning: '#f59e0b',
  'warning-container': '#fffbeb',
  'on-warning-container': '#b45309',
  'warning-line': '#fde68a',
  critical: '#e11d48',
  'critical-container': '#fff1f2',
  'on-critical-container': '#be123c',
  'critical-line': '#fecdd3',
  'ai-container': '#eef2ff',
  'on-ai-container': '#4338ca',
  'ai-line': '#c7d2fe',

  // Categorical chart series (validated: adjacent CVD ΔE >= 11 in both themes; light needs labels/table)
  'chart-1': '#4f46e5',
  'chart-2': '#f47230',
  'chart-3': '#00b894',
  'chart-4': '#f2a600',
  'chart-other': '#94a3b8',
};

const dark = {
  surface: '#0c1322',
  'surface-dim': '#0c1322',
  'surface-bright': '#323949',
  'surface-container-lowest': '#111827', // panels, cards, sidebar (Nocturne "Surface Base")
  'surface-container-low': '#161f2e', // inputs, quiet fills (rendered screen)
  'surface-container': '#191f2f',
  'surface-container-high': '#232a3a',
  'surface-container-highest': '#2e3545',
  'on-surface': '#dce2f7',
  'on-surface-variant': '#c7c4d7',
  'inverse-surface': '#dce2f7',
  'inverse-on-surface': '#293040',
  outline: '#908fa0',
  'outline-variant': '#334155',
  'surface-tint': '#c0c1ff',
  primary: '#c0c1ff',
  'on-primary': '#ffffff',
  'primary-container': '#4f46e5', // Electric Indigo, active nav / primary buttons
  'on-primary-container': '#e0e7ff',
  'inverse-primary': '#494bd6',
  secondary: '#94a3b8', // Nocturne "Medium Contrast"
  'on-secondary': '#0f172a',
  'secondary-container': '#1e293b',
  'on-secondary-container': '#cbd5e1',
  tertiary: '#7bd0ff',
  'on-tertiary': '#00354a',
  'tertiary-container': '#009bd1',
  'on-tertiary-container': '#002d40',
  error: '#ffb4ab',
  'on-error': '#690005',
  'error-container': '#3f121e',
  'on-error-container': '#fda4af',
  'primary-fixed': '#e1e0ff',
  'primary-fixed-dim': '#c0c1ff',
  'on-primary-fixed': '#07006c',
  'on-primary-fixed-variant': '#2f2ebe',
  'secondary-fixed': '#6ffbbe',
  'secondary-fixed-dim': '#4edea3',
  'on-secondary-fixed': '#002113',
  'on-secondary-fixed-variant': '#005236',
  'tertiary-fixed': '#c4e7ff',
  'tertiary-fixed-dim': '#7bd0ff',
  'on-tertiary-fixed': '#001e2c',
  'on-tertiary-fixed-variant': '#004c69',
  background: '#0c1322',
  'on-background': '#dce2f7',
  'surface-variant': '#2e3545',

  line: '#1e293b',
  'line-strong': '#334155',
  'line-subtle': '#172033',
  muted: '#64748b',
  success: '#34d399',
  'success-container': '#0a2a22',
  'on-success-container': '#6ee7b7',
  'success-line': '#14532d',
  warning: '#fbbf24',
  'warning-container': '#2b2110',
  'on-warning-container': '#fcd34d',
  'warning-line': '#78350f',
  critical: '#fb7185',
  'critical-container': '#3f121e',
  'on-critical-container': '#fda4af',
  'critical-line': '#881337',
  'ai-container': '#1b1f3b',
  'on-ai-container': '#a5b4fc',
  'ai-line': '#3730a3',

  'chart-1': '#818cf8',
  'chart-2': '#e76624',
  'chart-3': '#00a888',
  'chart-4': '#d28e05',
  'chart-other': '#64748b',
};

const fonts = {
  light: { headline: 'Inter', body: 'Inter', label: 'Inter', mono: "'JetBrains Mono'" },
  dark: { headline: "'Space Grotesk'", body: 'Geist', label: "'JetBrains Mono'", mono: "'JetBrains Mono'" },
};
const fallback = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const monoFallback = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const shadows = {
  light: {
    shell: '0 1px 8px rgba(0, 0, 0, 0.04)', // sidebar + top bar
    card: '0 1px 2px 0 rgba(15, 23, 42, 0.04)', // level 1
    'card-hover': '0 4px 6px -1px rgba(15, 23, 42, 0.06), 0 2px 4px -2px rgba(15, 23, 42, 0.04)', // level 2
    overlay: '0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.03)', // level 3
    glow: '0 0 0 1px rgba(199, 210, 254, 1)', // AI copilot inset accent
    focus: '0 0 0 3px rgba(79, 70, 229, 0.15)',
  },
  dark: {
    shell: '0 1px 12px rgba(0, 0, 0, 0.5)',
    card: '0 0 0 0 rgba(0, 0, 0, 0)',
    'card-hover': '0 8px 24px -4px rgba(0, 0, 0, 0.6)',
    overlay: '0 0 0 1px rgba(99, 102, 241, 0.25), 0 20px 40px -10px rgba(0, 0, 0, 0.8)',
    glow: '0 0 20px -5px rgba(99, 102, 241, 0.15)',
    focus: '0 0 0 1px #6366f1',
  },
};

// '#3525cd' -> '53 37 205' so Tailwind opacity modifiers (bg-primary/20) keep working
const channels = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

const cssVars = (palette, font, shadow) => ({
  ...Object.fromEntries(Object.entries(palette).map(([k, v]) => [`--color-${k}`, channels(v)])),
  '--font-headline': `${font.headline}, ${fallback}`,
  '--font-body': `${font.body}, ${fallback}`,
  '--font-label': `${font.label}, ${fallback}`,
  '--font-mono': `${font.mono}, ${monoFallback}`,
  ...Object.fromEntries(Object.entries(shadow).map(([k, v]) => [`--shadow-${k}`, v])),
});

// Type scale from Modern Focus; the dark theme swaps families only, so layout doesn't shift
const type = {
  'headline-xl': ['30px', '38px', '-0.02em', '600', 'headline'],
  'headline-lg': ['24px', '32px', '-0.015em', '600', 'headline'],
  'headline-md': ['18px', '26px', '-0.01em', '600', 'headline'],
  'headline-sm': ['15px', '22px', '-0.005em', '600', 'headline'],
  'body-lg': ['15px', '24px', '0em', '400', 'body'],
  'body-md': ['14px', '20px', '0em', '400', 'body'],
  'body-sm': ['13px', '18px', '0.005em', '400', 'body'],
  'label-md': ['13px', '18px', '0.01em', '500', 'label'],
  'label-sm': ['12px', '16px', '0.015em', '500', 'label'],
  'label-xs': ['11px', '14px', '0.04em', '600', 'label'],
};

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: Object.fromEntries(Object.keys(light).map((k) => [k, `rgb(var(--color-${k}) / <alpha-value>)`])),
      fontFamily: {
        sans: ['var(--font-body)'],
        headline: ['var(--font-headline)'],
        body: ['var(--font-body)'],
        label: ['var(--font-label)'],
        mono: ['var(--font-mono)'],
        // Per-token families, so markup copied from the designs ("font-label-md") works as-is
        ...Object.fromEntries(Object.entries(type).map(([k, t]) => [k, [`var(--font-${t[4]})`]])),
      },
      fontSize: Object.fromEntries(
        Object.entries(type).map(([k, [size, lineHeight, letterSpacing, fontWeight]]) => [
          k,
          [size, { lineHeight, letterSpacing, fontWeight }],
        ])
      ),
      // Radius as rendered in the screens (also Nocturne's scale). Note: Modern Focus DESIGN.md
      // lists a larger scale (DEFAULT 8px, lg 16px) that the screens don't actually use.
      borderRadius: {
        sm: '0.125rem',
        DEFAULT: '0.25rem',
        md: '0.375rem',
        lg: '0.5rem',
        xl: '0.75rem',
        full: '9999px',
      },
      spacing: {
        gutter: '1rem',
        'gutter-desktop': '1.25rem',
        margin: '1rem',
        'margin-desktop': '1.5rem',
        'space-xs': '0.25rem',
        'space-sm': '0.5rem',
        'space-md': '0.75rem',
        'space-lg': '1rem',
        'space-xl': '1.5rem',
        sidebar: '15rem', // 240px expanded rail
        topbar: '4rem',
      },
      boxShadow: Object.fromEntries(Object.keys(shadows.light).map((k) => [k, `var(--shadow-${k})`])),
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ':root': { ...cssVars(light, fonts.light, shadows.light), colorScheme: 'light' },
        '.dark': { ...cssVars(dark, fonts.dark, shadows.dark), colorScheme: 'dark' },
      });
    }),
  ],
};
