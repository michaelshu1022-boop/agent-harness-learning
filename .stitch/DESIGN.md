---
name: Agent Harness Learning Guide
colors:
  surface: '#f9fafb'
  surface-dim: '#e4e4e7'
  surface-bright: '#ffffff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f4f4f5'
  surface-container: '#eceef0'
  surface-container-high: '#e4e4e7'
  surface-container-highest: '#d4d4d8'
  on-surface: '#18181b'
  on-surface-variant: '#52525b'
  inverse-surface: '#18181b'
  inverse-on-surface: '#f9fafb'
  outline: '#71717a'
  outline-variant: '#e4e4e7'
  surface-tint: '#0f766e'
  primary: '#0f766e'
  on-primary: '#ffffff'
  primary-container: '#f0fdfa'
  on-primary-container: '#115e59'
  secondary: '#3f3f46'
  on-secondary: '#ffffff'
  secondary-container: '#f4f4f5'
  on-secondary-container: '#27272a'
  error: '#be123c'
  on-error: '#ffffff'
  error-container: '#fff1f2'
  on-error-container: '#9f1239'
  background: '#f9fafb'
  on-background: '#18181b'
typography:
  display-lg:
    fontFamily: Outfit, Noto Sans SC
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.03em
  headline-md:
    fontFamily: Outfit, Noto Sans SC
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 42px
    letterSpacing: -0.02em
  body-base:
    fontFamily: Outfit, Noto Sans SC
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 28px
    letterSpacing: '0'
  body-bold:
    fontFamily: Outfit, Noto Sans SC
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: '0'
  label-mono:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.06em
rounded:
  sm: 0.5rem
  DEFAULT: 0.75rem
  md: 1rem
  lg: 1.5rem
  xl: 2rem
  full: 9999px
spacing:
  unit: 8px
  xs: 8px
  sm: 16px
  md: 24px
  lg: 32px
  xl: 48px
  gutter: 24px
  margin-mobile: 16px
  margin-desktop: 48px
---

# Design System: Agent Harness Learning Guide

> Generated using installed Stitch skills (`taste-design`, `design-md`, `stitch-extract-design-md`, `enhance-prompt`). Stitch MCP remote screen generation was not invoked in this Remote environment; this specification serves as the single source of truth governing the Vue 3 + GSAP implementation.

## Configuration — Taste Dials

| Dial | Level | Rationale |
|------|-------|-----------|
| **Creativity** | `7` | Architectural editorial clarity with confident asymmetric splits and bespoke interactive diagrams, avoiding theatrical clutter |
| **Density** | `5` | Balanced long-form technical monograph density — generous breathing room around deep conceptual content |
| **Variance** | `7` | Asymmetric hero split, asymmetric empirical bento grid, hairline divider synthesis lists, and interactive 7-node flow board |
| **Motion Intent** | `6` | Weighty spring-like GSAP choreography, staggered cascade reveals, perpetual flow pulse — strictly GPU `transform` & `opacity` |

## 1. Visual Theme & Atmosphere

A restrained, gallery-airy technical study handbook modeled after a sunlit architectural studio. Every surface relies on a unified Zinc neutral scale anchored by a single calibrated accent — **Deep Studio Teal (`#0F766E`)** — eliminating competing chromatic noise so the learner's eye moves naturally across concepts, end-to-end execution flows, and progressive design stages.

Hierarchy is communicated through crisp typographic weight contrast, deliberate asymmetric grids, whisper-soft diffused elevation, and hairline structural dividers instead of nested boxes. Epistemic distinction between **primary public sources** and **synthesized engineering takeaways** is achieved cleanly through archival neutral documentary cards versus softly tinted Studio Teal synthesis panels.

## 2. Color Palette & Roles

### Primary Foundation (Unified Zinc Neutral System)
- **Studio Alabaster Canvas** (`#F9FAFB`) — Primary viewport background surface. Calm, glare-free canvas for sustained Chinese technical reading.
- **Pure Gallery Surface** (`#FFFFFF`) — Elevated reading containers, interactive architecture explorer, and primary flowchart board.
- **Muted Zinc Surface** (`#F4F4F5`) — Subtle recessed panels, segmented toggle tracks, table headers, and documentary citation pills.
- **Whisper Border** (`rgba(228, 228, 231, 0.85)`) — Hairline 1px structural dividers and card boundaries.
- **Diffused Studio Shadow** (`0 20px 40px -15px rgba(24, 24, 27, 0.06)`) — Wide, soft ambient elevation without harsh drop shadows.

### Accent & Interactive (Single Calibrated Accent, Saturation < 80%)
- **Deep Studio Teal** (`#0F766E`) — Sole chromatic accent used for primary CTA actions, active navigation underlines, Model reasoning focal node, synthesis distinction, and completion progress indicators.
- **Studio Teal Mist** (`#F0FDFA`) — Soft tonal tint reserved exclusively for **综合归纳（Synthesis）** blocks, active acceptance checklists, and selected interactive states.
- **Studio Teal Hairline** (`#99F6E4` / `rgba(15, 118, 110, 0.24)`) — Crisp border framing synthesis and verified checklist containers.

### Typography & Text Hierarchy
- **Charcoal Zinc-950 Ink** (`#18181B`) — Primary headlines, strong labels, and documentary source accent bars (never pure `#000000`).
- **Steel Zinc-600 Body** (`#52525B`) — Primary Chinese body paragraphs and technical explanations.
- **Muted Zinc-500 Meta** (`#71717A`) — Metadata, dates, footnotes, and reserved pending-chapter captions.

### Functional States (Restrained Semantic Reserve)
- **Editorial Rose Alert** (`#BE123C` on `#FFF1F2`) — Strictly reserved for anti-pattern warnings and "what fails without this step" risk diagnostics.

## 3. Typography Rules

- **Display & UI Sans:** `Outfit` paired with `Noto Sans SC` — Modern geometric clarity with tight display tracking (`-0.03em`), controlled fluid `clamp()` scaling, and bold weight-driven hierarchy (`600–700`). `Inter` and generic serif stacks (`Georgia`, `Times New Roman`, `Garamond`) are strictly banned.
- **Body Prose:** `Noto Sans SC` at `400` weight, minimum `1rem` (`16px`), relaxed `1.78` line-height for Chinese reading comfort, constrained to `65ch` measure in narrative zones.
- **Monospace Metadata & Telemetry:** `JetBrains Mono` with tabular numerals for step indices (`01`–`07`), stage codes (`STAGE 00`–`05`), empirical numbers (`52.8% → 66.5%`), and source citations (`[01]`–`[12]`).

## 4. Component Stylings

- **Buttons:** Flat surfaces with zero outer glow. Primary CTA uses **Deep Studio Teal (`#0F766E`)** fill with Pure White text, subtly rounded corners (`0.75rem`), minimum `44px` tap height, and tactile push feedback (`scale(0.985)` on active). Maximum **one** primary CTA in the Hero section.
- **Cards & Containers:** Generously rounded corners (`1.5rem` for primary panels, `0.875rem` for inner cards), Pure Gallery Surface (`#FFFFFF`), Whisper Border, and Diffused Studio Shadow. High-density synthesis points and reference lists use clean `border-top` dividers and negative space instead of nested card boxes.
- **Navigation:** Sticky translucent alabaster header with `2px` GSAP reading progress hairline, generous horizontal spacing, subtle `2px` Deep Studio Teal bottom active indicator, and clean mobile slide-down menu below `768px` with `>= 44px` tap targets.
- **Interactive Diagrams & Steppers:** Clean CSS Grid spatial zones with zero overlapping text; Model reasoning node highlighted in Deep Studio Teal against Charcoal Zinc-950 Harness control nodes.

## 5. Layout Principles

- **Asymmetric Composition:** Split-screen Hero (`1.08fr / 0.92fr`) with left narrative and right architectural explorer. Empirical evidence uses an asymmetric `1.3fr / 1fr` Bento split (zero 3-equal-card horizontal rows anywhere on the page).
- **Containment & Rhythm:** Centered `max-width: 1280px` container, fluid edge padding (`clamp(1rem, 4vw, 3rem)`), and proportional vertical section rhythm (`clamp(3.5rem, 7vw, 6rem)`).
- **Strict Responsive Collapse (`< 768px`):** Every multi-column grid collapses cleanly to single column (`1fr`) with zero horizontal overflow, full-width primary buttons, and minimum `44px` interactive targets.

## 6. Motion & Interaction (GSAP Intent)

- **Spring-Like Weighty Curves:** GSAP `power4.out` and subtle `back.out(1.2)` transitions — zero linear easing on UI entrances or state transitions.
- **Staggered Cascade Reveals:** Viewport sections and card groups reveal sequentially (`0.06s–0.08s` stagger) using `ScrollTrigger` (`once: true`).
- **Perpetual Micro-Interactions:** Subtle infinite pulse on the active execution-flow node indicator and smooth flowing dashed loop connector along the `06 → 02` feedback arc.
- **Hardware Performance:** Exclusively animate `transform` and `opacity`; never animate layout properties (`top`, `left`, `width`, `height`). Full `prefers-reduced-motion` support.

## 7. Anti-Patterns (Explicitly Banned)

- No emojis anywhere in UI copy or labels
- No `Inter` font and no generic serifs (`Georgia`, `Times New Roman`, `Garamond`, `Palatino`)
- No pure black (`#000000`) and no neon/purple glows
- No mixed warm-paper and cool-slate gray drift (unified Zinc neutral scale only)
- No 3-column equal-width feature card grids
- No centered Hero layouts or multiple competing Hero CTAs
- No `LABEL // YEAR` formatting or filler scroll prompts ("Scroll to explore", bouncing arrows)
- No fabricated metrics — all statistics trace directly to cited primary sources
