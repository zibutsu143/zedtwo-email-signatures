# Design System Master File — ZedTwo Suite

> **Generated & grounded in UI/UX Pro Max (`Edo Iron & Slate` — Enterprise & SaaS Dark Mode)**
> **Theme Palette (Nippon no Dentōshoku / Sanzo Wada):** *Tetsu-kon* (`#17184B`) · *Ai-nezumi* (`#2B374B`) · *Hanada-iro* (`#2792C3`) · *Asagi-iro* (`#33A6B8`) · *Gofun-iro* (`#FFFFFB`) · *Minato-nezumi* (`#80989B`)

---

## 1. Visual Theme & Color Tokens

| Token / CSS Variable | Name | Hex / Value | WCAG AA Role |
|---|---|---|---|
| `--zt-bg` / `--bg-canvas` / `--color-background` | Tetsu-kon (Canvas) | `#17184B` | Root page background, app backdrop |
| `--zt-surface-1` | Deep Tetsu-kon (Shell) | `#12143D` | Top bar, sidebars, table headers, drawers |
| `--zt-surface-2` / `--bg-surface` / `--color-card` | Ai-nezumi (Surface / Card) | `#2B374B` | Primary cards, panels, modals |
| `--zt-surface-3` / `--color-muted` | Kachi-iro Slate (Sub-surface) | `#232B45` | Secondary buttons, muted wells, inactive pills |
| `--zt-surface-hover` | Elevated Hover | `#36455E` | Hover background on slate surfaces |
| `--zt-input-bg` | Deep Indigo Input Well | `#141742` | `<input>`, `<select>`, `<textarea>` wells |
| `--zt-border` | Structural Border | `#3D4F69` | Subtle card & table hairlines |
| `--zt-border-strong` / `--border-subtle` / `--color-border` | Minato-nezumi (Strong Border) | `#80989B` | Interactive input/card borders (`3.93:1` on Card, `5.42:1` on Canvas) |
| `--zt-text` / `--text-primary` / `--color-foreground` | Gofun-iro (Primary Ink) | `#FFFFFB` | Primary headings & copy (`16.51:1` on Canvas, `11.97:1` on Card) |
| `--zt-text-secondary` | Soft Gofun | `#E6ECEE` | Secondary body copy (`13.87:1` on Canvas, `10.05:1` on Card) |
| `--zt-text-muted` / `--text-muted-aa` / `--color-muted-foreground` | Minato-nezumi AA | `#98AEB1` | Muted labels on `#2B374B` cards (`5.15:1` AA) and `#17184B` canvas (`7.11:1` AA) |
| `--zt-accent` / `--accent-primary` / `--color-primary` | Hanada-iro (Primary Accent) | `#2792C3` | Primary CTAs, active tabs, brand highlights |
| `--zt-on-accent` / `--color-on-primary` | Tetsu-kon Ink on Primary | `#17184B` | **Mandatory text color on `#2792C3` fill** (`4.72:1` AA; never `#FFFFFF`) |
| `--zt-accent-hover` / `--accent-subtle` / `--color-secondary` | Asagi-iro (Secondary Accent / Ring) | `#33A6B8` | Hover fill (`5.74:1` w/ `#17184B`), `:focus-visible` outline & `--color-ring` |
| `--zt-link` | Accessible Cyan-Indigo Link | `#5EC4D4` | Inline links & active label text on `#2B374B` cards (`5.90:1` AA) |
| `--color-destructive` | Coral Danger | `#F87171` | Destructive CTA fill (`5.98:1` on Canvas; text `#17184B`, alert ink `#FCA5A5`) |

---

## 2. Typography

- **UI Font:** `Plus Jakarta Sans`, `-apple-system`, `BlinkMacSystemFont`, `"Segoe UI"`, `sans-serif`
- **Monospace:** `JetBrains Mono`, `ui-monospace`, `SFMono-Regular`, `monospace` (telemetry IDs, XML snippets, placeholder tags, tenant IDs)
- **Numbers:** Use `tabular-nums` for license counts, MVR currency totals, message counts, and latency metrics.

---

## 3. UI & Accessibility Rules (WCAG AA + Anti-Patterns)

1. **Email Paper Exception:** The WYSIWYG signature editor canvas (`.editor-canvas`), signature thumbnail cards (`.sig-thumb-box`), template gallery previews, delivery email simulator viewport, and Outlook Taskpane `#previewBox` **MUST retain crisp white background (`#ffffff`) and dark ink (`#111827`)** inside `#2B374B` / `#80989B` dark chrome so HTML email colors remain true-to-mail-client.
2. **Primary Button Ink Rule:** Solid `#2792C3` (*Hanada-iro*) buttons, active pills, and filled badges MUST use dark `#17184B` (*Tetsu-kon*) text (`4.72:1` AA), never white `#FFFFFF` (`3.50:1` FAIL).
3. **Muted Text on Cards:** On `#2B374B` (*Ai-nezumi*) surfaces, always use `#98AEB1` (`5.15:1` AA) for muted captions/table headers — reserve raw `#80989B` (*Minato-nezumi*) for borders, dividers, icons (`>= 3:1`), and muted text directly on `#17184B` Canvas (`5.42:1`).
4. **No Emojis as UI Icons:** Use crisp `lucide-react` icons with `aria-hidden="true"` on decorative icons and accessible labels on icon-only controls.
5. **Focus & Reduced Motion:** Every interactive element receives `:focus-visible` `2px solid #33A6B8` outline, and `@media (prefers-reduced-motion: reduce)` disables non-essential motion.
6. **Domain Invariants:** Zero CodeTwo, Microsoft, or ISO certification branding anywhere in UI strings. Billing & plan pricing exclusively in **MVR** (Maldivian Rufiyaa).
