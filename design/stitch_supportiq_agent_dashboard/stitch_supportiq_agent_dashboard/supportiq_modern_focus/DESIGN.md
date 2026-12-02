---
name: SupportIQ Modern Focus
colors:
  surface: '#f7f9fb'
  surface-dim: '#d8dadc'
  surface-bright: '#f7f9fb'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f4f6'
  surface-container: '#eceef0'
  surface-container-high: '#e6e8ea'
  surface-container-highest: '#e0e3e5'
  on-surface: '#191c1e'
  on-surface-variant: '#464555'
  inverse-surface: '#2d3133'
  inverse-on-surface: '#eff1f3'
  outline: '#777587'
  outline-variant: '#c7c4d8'
  surface-tint: '#4d44e3'
  primary: '#3525cd'
  on-primary: '#ffffff'
  primary-container: '#4f46e5'
  on-primary-container: '#dad7ff'
  inverse-primary: '#c3c0ff'
  secondary: '#505f76'
  on-secondary: '#ffffff'
  secondary-container: '#d0e1fb'
  on-secondary-container: '#54647a'
  tertiary: '#434853'
  on-tertiary: '#ffffff'
  tertiary-container: '#5b606b'
  on-tertiary-container: '#d7dbe8'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#e2dfff'
  primary-fixed-dim: '#c3c0ff'
  on-primary-fixed: '#0f0069'
  on-primary-fixed-variant: '#3323cc'
  secondary-fixed: '#d3e4fe'
  secondary-fixed-dim: '#b7c8e1'
  on-secondary-fixed: '#0b1c30'
  on-secondary-fixed-variant: '#38485d'
  tertiary-fixed: '#dee2ef'
  tertiary-fixed-dim: '#c2c6d3'
  on-tertiary-fixed: '#171c25'
  on-tertiary-fixed-variant: '#424751'
  background: '#f7f9fb'
  on-background: '#191c1e'
  surface-variant: '#e0e3e5'
typography:
  headline-xl:
    fontFamily: Inter
    fontSize: 30px
    fontWeight: '600'
    lineHeight: 38px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 22px
    letterSpacing: -0.005em
  body-lg:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: 0em
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0em
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
    letterSpacing: 0.005em
  label-md:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.015em
  label-xs:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.25rem
  margin: 1rem
  margin-desktop: 1.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style

This design system is engineered specifically for frontline customer support specialists and tier-2 agents who spend 8+ hours a day inside dense information environments. The brand personality is grounded, empathetic, surgically precise, and quietly intelligent. It balances modern SaaS utility with an atmosphere of absolute cognitive calm—drawing heavy inspiration from tools like Linear and modern Intercom.

The design movement is **Refined Utilitarian Minimalism**:
- **Cognitive Ergonomics:** Reduces visual friction through disciplined hierarchy, high-contrast text against low-strain backgrounds, and predictable spatial relationships.
- **Subtle Modernism:** Clean geometric line work, structured slate borders, and deliberate micro-interactions replace heavy decoration.
- **Purposeful Color:** Chromatic intensity is strictly reserved for state changes, critical workflow cues, and active focus. The interface operates as an un-distracting canvas, elevating customer context above visual noise.

## Colors

The color architecture is built around an anti-fatigue philosophy for continuous daylight monitor usage.

### Surface and Neutrals
- **Canvas Base:** `#F8FAFC` (Slate 50) forms the ambient floor of the workspace, cutting harsh white-point glare while maintaining crisp contrast.
- **Elevated Surfaces / Cards:** `#FFFFFF` (Pure White) defines interactive cards, panels, and modals, creating immediate optical differentiation against the canvas.
- **Structural Borders:** `#E2E8F0` (Slate 200) serves as the persistent structural boundary for all card perimeters, column dividers, and list separators. Sub-borders and subtle insets use `#F1F5F9` (Slate 100).
- **Text & Foreground:**
  - Primary Text: `#0F172A` (Slate 900) for headlines and high-priority ticket content.
  - Secondary Text: `#475569` (Slate 600) for metadata, timestamps, and secondary table rows.
  - Muted/De-emphasized: `#94A3B8` (Slate 400) for keyboard shortcuts, placeholders, and inactive states.

### Primary & Action Accent
- **Primary Brand / Action:** `#4F46E5` (Indigo 600) handles primary buttons, active thread highlights, and primary focus rings.
- **Soft Tint Surface:** `#EEF2FF` (Indigo 50) provides the background for selected rows, active agent badges, and focused state indicators.
- **Hover Primary:** `#4338CA` (Indigo 700).

### Functional Semantics (Strictly Reserved)
Semantic colors are never decorative; they communicate status instantly:
- **Success / Resolved:** `#10B981` (Emerald 500) text/icon with `#ECFDF5` (Emerald 50) background badge.
- **Warning / Pending Agent Action:** `#F59E0B` (Amber 500) text/icon with `#FFFBEB` (Amber 50) background badge.
- **Critical / Urgent SLA Escalation:** `#E11D48` (Rose 600) exclusively for overdue tickets, critical error states, and unhandled high-tier incidents. Surface accompaniment: `#FFF1F2` (Rose 50).

## Typography

Typography relies entirely on `Inter` to deliver objective clarity across tabular interfaces, multi-line chat views, and telemetry feeds. Weights are restricted to `400` (Regular), `500` (Medium), and `600` (Semi-bold) to preserve a crisp, technical feel without unnecessary visual weight.

- **Numerics & Monospace Usage:** Tabular numbers (`tnum`) should be enabled for time durations, ticket IDs, queue metrics, and response counters to maintain strict vertical alignment.
- **Micro-Copy & Metadata:** `label-xs` is uppercase-tracked for section headers, ticket category labels, and SLA pills to ensure immediate legibility even at minute sizes.
- **Editorial Rhythm:** In ticket conversation threads, `body-md` is default for readability, paired with generous line height (`20px`) to prevent eye fatigue during lengthy message review.

## Layout & Spacing

The layout is built for high information density without visual crowding, adopting a persistent three-pane operational structure.

### The Shell Architecture
- **Persistent Left Navigation Rail / Sidebar:** Fixed width (`64px` collapsed icon state, `240px` expanded state) anchored to the left screen margin. Houses global views, inbox filters, queues, and agent status.
- **Secondary Ticket List Pane:** Variable width (`320px` to `380px`), vertical scrolling list displaying queue items with tight, rhythmic paddings (`space-sm` vertical, `space-md` horizontal).
- **Workspace & Inspector (Main Pane):** Fluid container occupying the remaining viewport, divided into conversation center (`min-w-[540px]`) and collapsible contextual customer sidebar (`320px` fixed).

### Responsive Adaptation
- **Desktop (1280px+):** Full 3-pane experience displayed side-by-side without horizontal scrolling. Gutters set to `1.25rem` (`gutter-desktop`).
- **Tablet (768px - 1279px):** Inspector rail collapses into an off-canvas slide-out sheet. Ticket list collapses into an overlay menu or full-pane toggle.
- **Mobile (<768px):** Single-pane linear drilldown. Navigation converts to a drawer, prioritizing the active conversation card. Margins collapse to `1rem` (`margin`).

### Spacing Principles
- Padding inside cards and conversation bubbles sticks rigorously to multiples of 4px.
- Internal component gaps use `space-sm` (`8px`) for tight pairings (icon + label), `space-md` (`12px`) for stacked form inputs, and `space-xl` (`24px`) for section separations.

## Elevation & Depth

This system avoids heavy, distracting skeuomorphic drop shadows, opting instead for **low-contrast outline separation** complemented by feather-light ambient diffusion.

### Elevation Hierarchy
1. **Level 0 (Flat / Canvas):** `#F8FAFC`. Background frame, static gutters, and container canvas. Zero shadow.
2. **Level 1 (Default Card & Panel Surfaces):** `#FFFFFF` surface bounded by a continuous `1px solid #E2E8F0` border. Shadow: `0 1px 2px 0 rgba(15, 23, 42, 0.04)`. Used for conversation feeds, dashboard widgets, and sidebar panels.
3. **Level 2 (Hover & Active Focus):** Used when hovering interactive ticket rows or active cards. Border transitions to `#CBD5E1` (Slate 300). Shadow: `0 4px 6px -1px rgba(15, 23, 42, 0.06), 0 2px 4px -2px rgba(15, 23, 42, 0.04)`.
4. **Level 3 (Overlays & Dropdowns):** Popovers, agent command bars (`Cmd+K`), and user assignment flyouts. Surface `#FFFFFF`, border `1px solid #E2E8F0`, with diffuse ambient depth: `0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.03)`.
5. **Level 4 (Modals & Emergency Alerts):** Centered floating dialogs with a backdrop scrim of `#0F172A` at `20%` opacity with a subtle `2px` blur.

## Shapes

The design system maintains a balanced geometry with **Level 2 Roundedness** (base `8px` / `0.5rem`). This strikes the right medium between corporate tool precision and modern, approachable SaaS aesthetics.

- **Base Elements (`0.5rem` / 8px):** Standard buttons, text fields, menu dropdown items, search bars, and conversation message bubbles.
- **Structural Cards (`0.75rem` / 12px):** All major content cards, queue panels, and customer summary wrappers.
- **Pills / Full Round (`9999px`):** Status indicator tags, keyboard shortcut hints, agent presence avatars, and count indicators.

## Components

### Buttons
- **Primary:** Background `#4F46E5`, text `#FFFFFF`, font-weight 500, height 36px (compact) or 40px (default), corner radius 8px. Hover: `#4338CA`. Active focus: 2px ring `#4F46E5` with 2px white offset.
- **Secondary / Neutral:** Background `#FFFFFF`, border `1px solid #E2E8F0`, text `#0F172A`. Hover: `#F8FAFC` and border `#CBD5E1`.
- **Ghost / Subtle:** Transparent background, text `#475569`. Hover: background `#F1F5F9`, text `#0F172A`. Ideal for toolbar icons and navigation items.
- **Destructive:** Background `#FFF1F2`, text `#E11D48`, border `1px solid #FECDD3`. Hover: background `#FFE4E6`.

### Chips & Status Badges
- Compact height (20px to 24px), font size 12px, font-weight 500, rounded 9999px (pill).
- **Resolved:** Background `#ECFDF5`, text `#047857`, border `1px solid #A7F3D0`. Includes a 6px solid emerald dot.
- **Pending:** Background `#FFFBEB`, text `#B45309`, border `1px solid #FDE68A`.
- **Urgent / Critical:** Background `#FFF1F2`, text `#BE123C`, border `1px solid #FECDD3`.
- **AI-Suggested Tag:** Background `#EEF2FF`, text `#4338CA`, border `1px solid #C7D2FE` with a sparkling indicator icon.

### Form Inputs & Search
- Surface `#FFFFFF`, border `1px solid #E2E8F0`, text `#0F172A`, placeholder `#94A3B8`. Height 36px.
- Focus state: Border color `#4F46E5`, outline none, box-shadow `0 0 0 3px rgba(79, 70, 229, 0.15)`.
- Global search incorporates inline shortcut pill (`Cmd+K`) rendered in `#F1F5F9` border `#E2E8F0` text `#64748B`.

### Lists & Queue Tables
- Headers: `#F8FAFC` background, text uppercase `label-xs` `#64748B`, height 32px, bottom border `1px solid #E2E8F0`.
- Rows: `#FFFFFF` base, height 52px, padding horizontal `16px`. Hover brings subtle transition to `#F8FAFC`.
- Selected State: Background `#EEF2FF`, left border highlighted with a 3px vertical `#4F46E5` strip.

### Checkboxes & Radios
- Size 16px × 16px, corner radius 4px (checkbox) or 50% (radio).
- Default: Border `1.5px solid #CBD5E1`, background `#FFFFFF`.
- Checked: Border `#4F46E5`, background `#4F46E5`, icon white checkmark.

### Cards & Ticket Containers
- Border `1px solid #E2E8F0`, background `#FFFFFF`, corner radius 12px.
- Card Header: Separated by a thin `1px solid #F1F5F9` rule or floating with 16px padding.
- Internal padding: `16px` default, `20px` for conversation message blocks.

### Specialized AI Component: AI Copilot Suggestion Box
- Background `#F8FAFC`, accented by an inset border `1px solid #C7D2FE`.
- Header featuring an Indigo gradient icon, concise summary text in `body-sm` (`#334155`), and quick-action buttons ("Insert into reply", "Regenerate") styled in compact secondary button variants.