# Design System Master File — ZedTwo Platform

> Verified with UI/UX Pro Max (`SaaS cloud software console` + `Dark Mode (OLED)` + `Plus Jakarta Sans`).

**Project:** ZedTwo Enterprise Email Signatures & Multi-Tenant Cloud Platform
**Architecture:** Obsidian Dark + Slate Grey + Sapphire Blue (`black, grey and blue`)
**Design Dials:** Variance 4/10 (Balanced / Modern) | Motion 2/10 (Subtle) | Density 7/10 (Control Plane)

---

## Global Tokens (`src/index.css`)

| Role | Hex | CSS Variable | Usage |
|------|-----|--------------|-------|
| Canvas Base | `#080b11` | `--zt-bg` | Root app viewport background |
| Shell Surface | `#0d121b` | `--zt-surface-1` | Top navbar, collapsible sidebar, sticky bars |
| Card Surface | `#131a26` | `--zt-surface-2` | Content panels, data cards, table wrappers |
| Elevated Control | `#192233` | `--zt-surface-3` | Inputs, selects, table headers, hover cards, popovers |
| Hairline Border | `#232d3f` | `--zt-border` | Structural card & divider borders |
| Strong Border | `#313f59` | `--zt-border-strong` | Interactive controls, inputs, active outlines |
| Primary Text | `#f8fafc` | `--zt-text` | Headings, high-contrast labels (`>14:1` contrast) |
| Secondary Text | `#cbd5e1` | `--zt-text-secondary` | Body copy, table values |
| Muted Text | `#94a3b8` | `--zt-text-muted` | Helper text, subtitles, metadata |
| Primary Sapphire | `#2563eb` | `--zt-accent` | Primary CTA, active tab/nav indicator, focus rings |
| Hover Sapphire | `#3b82f6` | `--zt-accent-hover` | Bright highlights, links, focus ring |
| Email Sheet Canvas | `#ffffff` | `--zt-email-paper` | WYSIWYG signature thumbnails & compose previews ONLY |

## Typography
- **Primary Sans:** `Plus Jakarta Sans` (Weights 400, 500, 600, 700, 800)
- **Monospace:** `JetBrains Mono` (Rule IDs, Entra IDs, domains, HTML/telemetry codes)
- **Numeric Discipline:** Apply `tabular-nums` to seat counts, MVR billing figures, and telemetry metrics.

## Accessibility & UX Standards
- All interactive controls keep explicit `:focus-visible` `2px` `#3b82f6` rings (`focus-not-obscured`).
- Respect `@media (prefers-reduced-motion: reduce)` across transitions and spinners.
- Vector SVG icons only (`lucide-react`); zero emojis for navigation/system UI controls.
- Maintain `whitespace-nowrap`, `min-w-0 truncate`, and `shrink-0` on compact status pills/badges.
- Email composition stages (WYSIWYG Signature Editor canvas, signature thumbnails, email simulator preview) render signatures inside a crisp white email sheet framed by dark `#131a26` studio chrome so email colors remain accurate.
