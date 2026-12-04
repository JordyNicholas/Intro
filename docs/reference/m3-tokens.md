# Material 3 tokens (U-F2-1)

The color generator lives in `scripts/gen-m3-tokens.mjs`. The app imports `src/lib/theme/m3-tokens.generated.css` in `src/routes/+layout.svelte` and defines aliases in `src/app.css`. For example, `--canvas` maps to `--md-sys-color-surface`, `--rule` maps to `--md-sys-color-outline` for functional borders, and `--intro-caution` maps to `tertiary` (U-F2-2c).

The generator uses the `#1e4d6b` seed and the standard SchemeTonalSpot scheme at contrast **0**.

Shape, motion, and state layers live in `src/app.css`:

- Shape sizes are extra-small (4dp), small (8dp), medium (12dp), large (16dp), extra-large (28dp), and full (pill). Buttons, chips, and file buttons use full. Fields use extra-small, notices use medium, and dialogs use extra-large. The paper and editor surfaces have square corners.
- Motion includes standard and emphasized easing, short, medium, and long duration scales, and shared-axis X route and wizard transitions. Shared-axis transitions use `medium2` with emphasized accelerate and decelerate easing. Respect `prefers-reduced-motion`.
- State-layer opacities are 0.08 for hover, 0.10 for focus and pressed, and 0.16 for dragged. Static step indicators have no state layer.

Companions: [STACK.md](../design/STACK.md) · [branding.md](./branding.md) · [ADR 003](../decisions/003-material-3-padrao.md)

---

## Ink & Signal rollout

The Applications workspace and studio sidebar use scoped brand roles in `src/app.css`. Shared Material 3 controls inherit the Applications accent, surface, outline, and foreground aliases within that workspace; the generated scheme and paper roles do not change. Opening and returning from an application uses the existing shared-axis navigation mechanism with a 160 ms workspace-only transition. The Applications list also uses 160 ms for committed filter, sort, and paging changes, but not search keystrokes. Both respect OS reduced motion.

## Paper colors

The `--intro-paper-*` colors are fixed hex values for the always-light CV and letter surface. Tests compare those values to `.paper-sheet`. The generated light theme can change independently. The old v3.8 plan’s light-theme equality check is inapplicable to this implementation.

## Optional contrast experiments

Use `--contrast <n>` with `--stdout` or `--report-stdout`. The range is **−1 to 1**. The committed scheme uses level 0, and the app ships a single contrast level. An experiment at level 1 uses a 7:1 text floor (WCAG AAA) and a 3:1 outline floor. The test reports measured pairs on failure.

### Effect of `--contrast 0.5` on containers and fixed roles

At level 0.5, measured light-theme contrast fell for `on-*-container` and `on-*-fixed` against their corresponding backgrounds. The measurements below use seed `#1e4d6b`, MCU 0.4.0, and WCAG 2.x.

| Pair (light theme)                               | Contrast 0 | Contrast 0.5 |
| ------------------------------------------------ | ---------: | -----------: |
| `on-tertiary-container` / `tertiary-container`   |      7.286 |        5.178 |
| `on-secondary-container` / `secondary-container` |      7.225 |        5.191 |
| `on-primary-container` / `primary-container`     |      7.264 |        5.197 |

Treat 0.5 as an experiment.

## Caution

`--intro-caution` maps to `tertiary`, and `--intro-caution-container` maps to `tertiary-container`. Paper uses the fixed `--intro-paper-caution` value.

## Contrast report

Regenerate [the contrast report](./m3-contrast.generated.md) with `bun run gen:m3-tokens`. The generator and tests share the pair list in `src/lib/theme/m3-contrast-pairs.ts`. The `exception (dark)` label applies to `outline` on `surface-variant` when the light pair passes and the dark pair falls below the floor.

## R10 — Decorative use of `outline-variant`

`src/lib/theme/outline-variant-lint.test.ts` scans `src/**/*.{svelte,css,ts}` and `uno.config.ts`. Functional control boundaries and focus indicators use `outline`. The lint rejects `outline-variant`, equivalent Uno aliases, or a generic `rule` alias mapped to it in functional `border`, `outline`, `ring`, and `divide` usages.

The lint also checks `color-mix()`, arbitrary Uno border and ring values, focus `box-shadow`, DOM style writes, SVG `stroke`, and intermediate CSS variables. In Svelte, it scans `class` and `style` attributes, style blocks, and expressions.

- **Allowlist (L1 and M1/M3/M4).** Identify a specific use by its file, element or CSS selector, token line, property, and token. The line is where the token appears. Each occurrence needs its own entry, including identical uses on the same line. Missing files or targets fail as orphaned exceptions.
- **Aliases (L3).** Color aliases come from `theme.colors` in `uno.config.ts`. A shortcut does not create a color alias, although the lint still checks its literal classes in the config.
- **`box-shadow` (L2 and M2).** The lint evaluates each top-level layer. Focus selectors and spread-only rings count as functional. Vertical offset or blur without spread indicates elevation. Ambiguous values count as rings unless explicitly allowlisted.
- **`setProperty` (M5).** Static property names are checked directly. A variable, interpolated name, or custom property requires review and an explicit `setProperty` exception when justified.

### Classifying borders

The migration reviewed the following usage patterns. Inspect the current component before reusing a historical classification.

| Usage                                                                             | Material 3 role                                                      |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Decorative section dividers, header separators, and note rules                    | `outline-variant` or the `divider` alias where allowlisted           |
| Empty-state frames and static chips with sufficient visible context               | `outline-variant`                                                    |
| Panels and toolbars where surface or elevation makes the boundary clear           | `outline-variant` may fit                                            |
| ThemeToggle, setup selection controls, and interactive TemplatePreview thumbnails | `outline` for functional borders                                     |
| Static TemplatePreview thumbnail                                                  | Decorative container boundary                                        |
| Wizard progress bar                                                               | Review the state indicator and text independently of the border rule |

The Uno `btn-primary`, `chip-btn`, and `field-input` shortcuts use accent borders and focus outlines. `shared-controls.test.ts` protects their treatment.

## Bun lockfile

Use Bun and commit `bun.lock` for the product. CI and Tauri use `bun install --frozen-lockfile`. The archived `legacy/letter-studio/` project has its own npm lockfile.

## Gate Q-F0-T — `color-mix`

[ADR 003](../decisions/003-material-3-padrao.md#review-criteria) records the QA gate and the original Safari 16.0 / WebKitGTK 2.36 target.

- `color-mix()` is available from Safari 16.2. Use precalculated sRGB hex in custom properties, including the paper washes, because those properties have no cascade fallback for unsupported functions.
- A direct `color-mix()` declaration needs a solid fallback on the immediately preceding line for the same property or a positive `@supports` guard. Use a theme variable when a fixed light fallback would fail in dark mode. Dialogs use a per-theme `--backdrop` value.
- The test scans CSS, Svelte markup, Uno classes, and TypeScript `setProperty` calls. `scripts/mix-srgb.mjs` supplies `mixSrgbHex`.
- The original review left Ubuntu 22.04 WebKitGTK 2.36 support unverified.

`.gitattributes` marks the generated CSS and contrast report as `linguist-generated` with LF line endings.
