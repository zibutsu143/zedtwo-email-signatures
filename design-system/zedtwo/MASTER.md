# Design System Master File — ZedTwo Suite

> **Generated & grounded in UI/UX Pro Max (`Washi & Ai-zome` — Minimalist Light Mode)**
> **Theme Palette (Nippon no Dentōshoku / Sanzo Wada):** *Hakuji* (`#F8FBF8`) · *Kamenozoki* (`#EBF3F5`) · *Konjō* (`#192F60`) · *Tsuyukusa-iro* (`#38A1DB`) · *Nureba-iro* (`#0B0B0D`) · *Sabi-onando* (`#53727D`)

---

## 1. Visual Theme & Color Tokens

| Token / CSS Variable | Name | Hex / Value | WCAG AA Role |
|---|---|---|---|
| `--zt-bg` / `--bg-canvas` / `--color-background` | Hakuji (Canvas) | `#F8FBF8` | Warm porcelain root backdrop (`color-scheme: light`) |
| `--zt-surface-1` | Pale Kamenozoki (Shell) | `#EBF3F5` | Top bar, sidebars, table headers, drawers |
| `--zt-surface-2` / `--bg-surface` / `--color-card` | Kamenozoki (Surface / Card) | `#EBF3F5` | Primary cards, panels, modals |
| `--zt-surface-3` / `--color-muted` | Soft Washi Well | `#F8FBF8` | Nested tiles, secondary buttons, inactive filter pills |
| `--zt-surface-hover` | Misty Hover | `#DCE8EC` | Subtle hover highlight on Kamenozoki surfaces |
| `--zt-input-bg` | Porcelain Input Well | `#FFFFFF` | `<input>`, `<select>`, `<textarea>` wells (`19.66:1` w/ `#0B0B0D`) |
| `--zt-border` | Structural Washi Border | `#C2D5DC` | Card dividers & table hairlines |
| `--zt-border-strong` / `--border-subtle` / `--color-border` | Sabi-onando (Interactive Border) | `#53727D` | Input/button borders (`4.59:1` on Surface, `4.95:1` on Canvas) |
| `--zt-text` / `--text-primary` / `--color-foreground` | Nureba-iro (Primary Ink) | `#0B0B0D` | Headings & primary copy (`18.86:1` on Canvas, `17.48:1` on Card) |
| `--zt-text-secondary` | Deep Ink-Navy | `#1E293B` | Secondary prose (`13.99:1` on Canvas, `12.97:1` on Card) |
| `--zt-text-muted` / `--text-muted-aa` / `--color-muted-foreground` | Sabi-onando (Muted Text) | `#53727D` | Muted labels on `#F8FBF8` (`4.95:1` AA) and `#EBF3F5` (`4.59:1` AA) |
| `--zt-accent` / `--accent-primary` / `--color-primary` | Konjō (Primary Accent) | `#192F60` | Primary CTAs, active tabs, strong emphasis |
| `--zt-on-accent` / `--color-on-primary` | Hakuji Ink on Primary | `#F8FBF8` | **Mandatory text on `#192F60` fill** (`12.46:1` AAA) |
| `--zt-accent-hover` | Konjō Hover | `#234182` | Hover fill for `#192F60` primary CTAs (`9.37:1` w/ `#F8FBF8`) |
| `--accent-subtle` / `--color-secondary` / `--color-accent` | Tsuyukusa-iro (Secondary Accent) | `#38A1DB` | Accent trims, highlights & secondary pills w/ `#0B0B0D` ink (`6.83:1` AA; never white ink) |
| `--zt-link` | Ai-zome Link | `#155E8A` | Inline links & accent icons on `#EBF3F5` (`6.22:1` AA) and `#F8FBF8` (`6.72:1` AA) |
| `--color-destructive` | Crimson Danger | `#B91C1C` | Destructive CTA fill (`6.21:1` w/ `#F8FBF8`; alert ink `#991B1B` on `#FEE2E2`) |

---

## 2. Typography

- **UI Font:** `Inter`, `-apple-system`, `BlinkMacSystemFont`, `"Segoe UI"`, `sans-serif`
- **Monospace:** `JetBrains Mono`, `ui-monospace`, `SFMono-Regular`, `monospace` (telemetry IDs, XML snippets, placeholder tags, tenant IDs)
- **Numbers:** Use `tabular-nums` for license counts, MVR currency totals, message counts, and latency metrics.

---

## 3. UI & Accessibility Rules (WCAG AA + Anti-Patterns)

1. **Email Paper Exception:** The WYSIWYG signature editor canvas (`.editor-canvas`), signature thumbnail cards (`.sig-thumb-box`), template gallery previews, delivery email simulator viewport, and Outlook Taskpane `#previewBox` **MUST retain crisp white background (`#ffffff`) and dark ink (`#111827`)** framed cleanly with `#53727D` borders inside `#EBF3F5` (*Kamenozoki*) cards so HTML email markup renders accurately.
2. **Tsuyukusa-iro Accent Rule:** `#38A1DB` (*Tsuyukusa-iro*) fills MUST pair with dark `#0B0B0D` ink (`6.83:1` AA), NEVER white `#FFFFFF` (`2.88:1` FAIL). Solid primary actions use `#192F60` (*Konjō*) with `#F8FBF8` (*Hakuji*) ink (`12.46:1` AAA).
3. **Link & Text Legibility:** Never set small inline links to `#38A1DB` directly on light paper; always use `#155E8A` (`>= 6.22:1` AA) or `#192F60` (`>= 11.55:1` AAA). Status copy uses `#166534` (success), `#92400E` (warning), `#991B1B` (error).
4. **No Emojis as UI Icons:** Use crisp `lucide-react` icons with `aria-hidden="true"` on decorative icons and accessible labels on icon-only controls.
5. **Focus & Reduced Motion:** Every interactive element receives `:focus-visible` `2px solid #192F60` outline, and `@media (prefers-reduced-motion: reduce)` disables non-essential motion.
6. **Domain Invariants:** Zero CodeTwo, Microsoft, or ISO certification branding anywhere in UI strings. Billing & plan pricing exclusively in **MVR** (Maldivian Rufiyaa).
