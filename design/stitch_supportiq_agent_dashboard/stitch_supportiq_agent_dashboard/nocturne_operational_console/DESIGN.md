---
name: Nocturne Operational Console
colors:
  surface: '#0c1322'
  surface-dim: '#0c1322'
  surface-bright: '#323949'
  surface-container-lowest: '#070e1d'
  surface-container-low: '#141b2b'
  surface-container: '#191f2f'
  surface-container-high: '#232a3a'
  surface-container-highest: '#2e3545'
  on-surface: '#dce2f7'
  on-surface-variant: '#c7c4d7'
  inverse-surface: '#dce2f7'
  inverse-on-surface: '#293040'
  outline: '#908fa0'
  outline-variant: '#464554'
  surface-tint: '#c0c1ff'
  primary: '#c0c1ff'
  on-primary: '#1000a9'
  primary-container: '#8083ff'
  on-primary-container: '#0d0096'
  inverse-primary: '#494bd6'
  secondary: '#4edea3'
  on-secondary: '#003824'
  secondary-container: '#00a572'
  on-secondary-container: '#00311f'
  tertiary: '#7bd0ff'
  on-tertiary: '#00354a'
  tertiary-container: '#009bd1'
  on-tertiary-container: '#002d40'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#e1e0ff'
  primary-fixed-dim: '#c0c1ff'
  on-primary-fixed: '#07006c'
  on-primary-fixed-variant: '#2f2ebe'
  secondary-fixed: '#6ffbbe'
  secondary-fixed-dim: '#4edea3'
  on-secondary-fixed: '#002113'
  on-secondary-fixed-variant: '#005236'
  tertiary-fixed: '#c4e7ff'
  tertiary-fixed-dim: '#7bd0ff'
  on-tertiary-fixed: '#001e2c'
  on-tertiary-fixed-variant: '#004c69'
  background: '#0c1322'
  on-background: '#dce2f7'
  surface-variant: '#2e3545'
typography:
  headline-xl:
    fontFamily: Space Grotesk
    fontSize: 36px
    fontWeight: '600'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Space Grotesk
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Space Grotesk
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Space Grotesk
    fontSize: 20px
    fontWeight: '500'
    lineHeight: 28px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Geist
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-md:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '400'
    lineHeight: 14px
    letterSpacing: 0.04em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-desktop: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1.25rem
  space-xl: 2rem
---

## Brand & Style

This design system targets customer operations specialists, technical support engineers, and triage supervisors operating in low-light environments and extended nocturnal shifts (8+ continuous hours). The aesthetic marries mission-critical enterprise telemetry with ergonomic dark-mode engineering: precise, focused, and calm under operational pressure.

The design movement combines **Minimalism** with subtle **Glassmorphism / Glow Telemetry**. Interfaces prioritize reduced retinal glare through tiered chromatic depths, avoiding harsh pure-white flash points while providing instantaneous scannability for high-volume ticket queues, real-time AI copilot recommendations, and system health status. Visual cues lean on controlled luminescence rather than raw luminance.

## Colors

The color palette is engineered specifically for scotopic vision and reduced ocular strain during continuous nighttime operations:

- **Surface Tiers**:
  - Ground / Canvas (`#0B0F17`): Deep nocturnal void, serving as the master window container.
  - Surface Base (`#111827`): Panel backdrops, left navigation drawers, and secondary sidebars.
  - Surface Raised (`#1E293B`): Individual cards, conversational threads, data rows, and active modals.
  - Surface Elevated / Stroke Accent (`#334155`): Hover surfaces, tooltips, and high-visibility separators.
- **Brand & Signal Palette**:
  - **Electric Indigo** (`#6366F1`): Primary interactive cues, active navigation states, selected tickets, and AI co-pilot generative triggers. Emits an attenuated glow rather than high-contrast glare.
  - **Calm Emerald** (`#10B981`): Resolved metrics, operational status flags, high SLA health indicators, and positive sentiment markers.
  - **Atmospheric Cyan** (`#38BDF8`): Live incoming activity, automated bot telemetry, and customer typing presence.
- **Text & Foreground Hierarchy**:
  - High Contrast (`#F8FAFC`): Numerical telemetry, active ticket subject lines, user inputs.
  - Medium Contrast (`#94A3B8`): Body copy, conversational logs, label metadata.
  - Low Contrast / Muted (`#64748B`): Timestamps, keyboard shortcuts, disabled toggles, and column outlines.

## Typography

The typographic system pairs three specialized typefaces:
1. **Space Grotesk** delivers architectural clarity to high-level headers, metric totals, and panel titles without visual harshness.
2. **Geist** functions as the primary engine for high-density customer interactions, internal notes, and AI rationale generation—selected for its neutral, highly legible glyph construction under dark-pixel environments.
3. **JetBrains Mono** governs tactical readouts: SLA timers, ticket identifiers, agent keyboard hotkeys, status tokens, and payload payloads. Monospaced alignment prevents horizontal jitter during dynamic value ticks.

Text rendering must utilize `-webkit-font-smoothing: antialiased` to maintain crisp character definition against `#0B0F17` and `#111827` surfaces without line-weight bleed.

## Layout & Spacing

The workspace uses a dense, responsive **fluid multi-pane grid** configured to balance high information density with ample negative space to avoid cognitive fatigue:

- **Desktop (1440px+)**: A three-pane operational matrix:
  - Left rail (navigation & queue selection): Fixed 260px.
  - Central pane (active ticket stream & conversation history): Fluid min 640px.
  - Right rail (AI Copilot, customer context, SLA diagnostics): Fixed 380px or collapsable.
  - Gutters default to `gutter-desktop` (24px) between structural panels, with internal sub-card gaps relying on `space-md` (12px).
- **Tablet (768px - 1439px)**: Central pane remains fluid; auxiliary context panel converts to an overlay slide-out triggered by persistent telemetry badges.
- **Mobile (<768px)**: Single active viewport stack. View toggles switch between queue views, individual conversation focus, and AI diagnostics using persistent low-contrast bottom bars. Outer margins reduce to `margin` (16px).

## Elevation & Depth

To avoid blinding the user during nocturnal work, elevation is communicated through **tonal stratification** and **diffused ambient illumination** rather than blunt shadow casting:

- **Zero Ground**: Base application shell sits at `#0B0F17`.
- **Level 1 (Panels & Workspace Decks)**: Background `#111827` wrapped in a 1px structural outline of `#1E293B`.
- **Level 2 (Active Cards & Rows)**: Elevated to `#1E293B` with border `#334155`. On hover, applies an ambient, non-directional shadow: `0 8px 24px -4px rgba(0, 0, 0, 0.6)`.
- **Level 3 (Modals, Command Palettes, Popovers)**: `#1E293B` complemented by a 12px backdrop blur (`backdrop-filter: blur(12px)`) and a delicate electric edge glow: `0 0 0 1px rgba(99, 102, 241, 0.25), 0 20px 40px -10px rgba(0, 0, 0, 0.8)`.
- **AI Accent Glow**: Dynamic generative blocks and recommended responses utilize a breathing peripheral luminance: `0 0 20px -5px rgba(99, 102, 241, 0.15)`.

## Shapes

The design system maintains a **Soft (`1`)** shape language (4px - 12px radii scale). This delivers a disciplined, modern enterprise feel without the casual aesthetic of pill badges or the harsh severity of brutalist 90-degree corners:

- Base elements (buttons, inputs, telemetry badges, table headers): `rounded` (0.25rem / 4px).
- Containers, feed modules, and message cards: `rounded-lg` (0.5rem / 8px).
- Modals, flyout trays, and AI contextual inspectors: `rounded-xl` (0.75rem / 12px).
- Strictly avoid full pill buttons (`rounded-full`) except for numeric counters and micro online status pings.

## Components

### Buttons & Interactive Controls
- **Primary Action (AI & Core Submit)**: Filled `#6366F1` background, `#FFFFFF` text, subtle `0 0 12px rgba(99, 102, 241, 0.35)` glow. Hover triggers `#4F46E5`.
- **Secondary (Standard Operational)**: `#1E293B` background, 1px `#334155` border, `#F8FAFC` text. Hover transitions background to `#334155`.
- **Ghost / Tonal**: Transparent background with `#94A3B8` icon/text; hover yields `#1E293B`.

### Badges & Status Chips
- Height constrained to 22px using `label-sm` font.
- **SLA Active / Healthy**: Background `rgba(16, 185, 129, 0.12)`, text `#10B981`, border `1px solid rgba(16, 185, 129, 0.25)`.
- **AI Suggested**: Background `rgba(99, 102, 241, 0.12)`, text `#818CF8`, border `1px solid rgba(99, 102, 241, 0.25)`.
- **Escalation / Critical**: Background `rgba(239, 68, 68, 0.12)`, text `#F87171`, border `1px solid rgba(239, 68, 68, 0.25)`.

### Ticket Lists & Data Grids
- Rows utilize `#111827` background with a bottom border of 1px `#1E293B`.
- Row hover switches to `#1E293B` with immediate transition. Selected/active ticket features an active left border indicator: 3px solid `#6366F1`.
- Monospaced typography for ticket IDs (`#TK-8092`), timestamps (`03:42 UTC`), and SLA countdowns (`-00:14:22`).

### Input Fields & Response Composers
- Surface: `#0B0F17` inset into `#1E293B` cards.
- Border: 1px `#374151`, switching to `#6366F1` with an inner ring shadow on focus (`box-shadow: 0 0 0 1px #6366F1`).
- Typography: Geist at `body-md` in `#F8FAFC`, placeholder styled at `#64748B`.

### AI Copilot Card & Insights Drawer
- Framed in a distinct tinted gradient border: `linear-gradient(180deg, rgba(99, 102, 241, 0.4) 0%, rgba(30, 41, 59, 0.2) 100%)`.
- Includes instant one-click hotkey chips (`[TAB] Apply Suggestion`, `[CMD+K] Rewrite Tone`) using monospaced styling.
- Background uses `#161F30` (a subtle deep indigo-tinted slate) to immediately separate synthetic intelligence output from human customer text.