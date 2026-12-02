# Visual harness — `/dev/harness`

**Status:** Dev-only grid (U-F0-7b) + Linux visual baseline (U-F0-5). 404 in production and Tauri release.  
**Companions:** [`../testing.md`](../testing.md) · [`ux-conventions.md`](./ux-conventions.md) · U-F0-7a (#87)

A page that mounts the **real v1 components** in every applicable state × theme so QA can walk a fixed script and Playwright can pin a PNG per `[data-harness-cell]`. U-F2-2 wires generated M3 tokens (seed `#1e4d6b`) through app aliases and Roboto Flex; most PNGs change. Paper-sheet cells that only inherit Times + `--intro-paper-*` can stay byte-identical.

---

## How to open

```bash
bun run dev
```

Open [http://127.0.0.1:4317/dev/harness](http://127.0.0.1:4317/dev/harness).

The theme chips on the page only filter columns in memory. They do **not** write `intro-theme-v1`. ThemeToggle cells pass `previewPreference="light"` — they do not apply `data-theme` on `<html>` and do not write storage. Light / dark / `.paper-sheet` tokens on each cell are derived from `src/app.css` (`:root` and `:root[data-theme='dark']`), so they stay independent of the page and of the machine.

`bun run build`, `vite preview`, and `tauri:build` keep the route file but `load` calls `assertHarnessAvailable(dev)` and returns **404** when `!dev`.

---

## Data attributes (QA + U-F0-5)

Every cell is in the DOM even when a theme chip is unchecked (`hidden`). Selectors:

| Attribute                | Value                                                                      |
| ------------------------ | -------------------------------------------------------------------------- |
| `data-harness-cell`      | `{component}--{state}--{theme}`                                            |
| `data-harness-component` | registry id (`theme-toggle`, `busy-bar`…)                                  |
| `data-harness-state`     | `default` · `hover` · `focus` · `disabled` · `error` · `loading` · `empty` |
| `data-harness-theme`     | `light` · `dark` · `paper-sheet`                                           |

Example: `[data-harness-cell="theme-toggle--focus--dark"]`.

Registry: `src/lib/harness/matrix.ts`. Fixtures: Jane Doe / Acme Cloud / `example.com` (same names as U-F0-7a).

---

## Matrix

U-F0-7a did not publish a table. This registry is that PR’s example (`ThemeToggle`) and the simple components it read, plus the other existing Svelte components and the shared control shortcuts from [ux-conventions.md](./ux-conventions.md). States only where they apply.

| Component            | File                                                    | default    | hover      | focus | disabled | error      | loading | empty        |
| -------------------- | ------------------------------------------------------- | ---------- | ---------- | ----- | -------- | ---------- | ------- | ------------ |
| ThemeToggle          | `src/lib/components/studio/ThemeToggle.svelte`          | yes        | yes        | yes   | —        | —          | —       | —            |
| StudioLangToggle     | `src/lib/components/studio/StudioLangToggle.svelte`     | yes        | yes (chip) | yes   | —        | —          | —       | —            |
| StudioNav            | `src/lib/components/studio/StudioNav.svelte`            | yes        | yes        | yes   | —        | —          | —       | —            |
| BrandMark            | `src/lib/components/brand/BrandMark.svelte`             | yes        | —          | —     | —        | —          | —       | —            |
| BrandLockup          | `src/lib/components/brand/BrandLockup.svelte`           | yes        | —          | —     | —        | —          | —       | —            |
| BusyBar              | `src/lib/components/BusyBar.svelte`                     | —          | —          | —     | —        | —          | yes     | —            |
| NoticeRegion         | `src/lib/components/NoticeRegion.svelte`                | yes (ok)   | —          | —     | —        | yes (fail) | —       | yes          |
| TemplatePreview      | `src/lib/components/cv/TemplatePreview.svelte`          | yes        | yes        | —     | —        | —          | —       | yes (blank)  |
| TemplatePicker       | `src/lib/components/cv/TemplatePicker.svelte`           | yes        | —          | —     | —        | —          | —       | yes          |
| LetterTemplatePicker | `src/lib/components/letter/LetterTemplatePicker.svelte` | yes        | —          | —     | —        | —          | —       | yes          |
| SampleCvDialog       | `src/lib/components/cv/SampleCvDialog.svelte`           | yes (open) | —          | —     | —        | —          | —       | yes (closed) |
| LetterEditor         | `src/lib/components/LetterEditor.svelte`                | yes        | —          | —     | —        | —          | —       | yes          |
| btn-primary          | `uno.config.ts`                                         | yes        | yes        | yes   | yes      | —          | —       | —            |
| btn-secondary        | `uno.config.ts`                                         | yes        | yes        | yes   | yes      | —          | —       | —            |
| btn-outline          | `uno.config.ts`                                         | yes        | yes        | yes   | yes      | —          | —       | —            |
| field-input          | `uno.config.ts`                                         | yes        | —          | yes   | yes      | yes        | —       | yes          |
| chip-btn             | `uno.config.ts`                                         | yes        | yes        | yes   | yes      | yes        | —       | —            |

Each row × `light` / `dark` / `.paper-sheet`. Forced hover lives in `src/lib/harness/forced-hover.css` and is checked against the real `:hover` rules (`forced-hover.test.ts`). `field-input` has no `:hover` in `app.css` / Uno, so that state is omitted.

`forced-colors` stays on U-F0-8 / Q-F0 (ADR 003).

---

## Baseline visual (U-F0-5)

`e2e/harness-visual.spec.ts` takes one `toHaveScreenshot` per cell (144), located by `[data-harness-cell="{id}"]`. The inventory is locked at `HARNESS_CELL_COUNT = 144` — a new state or theme fails the unit test and the e2e count.

Wide product layouts clip in a 264px `minmax(16rem, 1fr)` cell. **StudioNav** (all 9), **TemplatePicker** default (3), and open **SampleCvDialog** (3) take `grid-column: 1 / -1` (`data-harness-span="row"`). The open dialog cell is **964px** tall (`overflow: visible`, no `inset: 0` clip; grew with Roboto Flex / M3 type scale). Default **LetterTemplatePicker** is **412px**. Product components are unchanged. The spec fails if any cell’s content `scrollWidth` / `scrollHeight` exceeds the cell `clientWidth` / `clientHeight`; exceptions must be named with a reason (`HARNESS_OVERFLOW_EXCEPTIONS`).

Playwright settings (spec + `playwright.config.ts`):

- `animations: 'disabled'`
- `reducedMotion: 'reduce'`
- viewport **1280×800**
- `caret: 'hide'`
- `scale: 'css'`
- `document.fonts.ready` after load (Roboto Flex Variable from `@fontsource-variable/roboto-flex`, no network)
- non-localhost requests aborted
- snapshot path `{arg}-{platform}{ext}` under `e2e/harness-visual.spec.ts-snapshots/` (Linux only; other OS skip)
- `expect.soft` in the 144-cell loop so one mismatch still reports the rest

**Tolerance (three knobs):**

- `maxDiffPixelRatio: 0.002` (0.2%). Roboto Flex Variable on Linux Chromium can shift a few antialiased fringe pixels. A 264×128 cell is 33 792 pixels; 0.2% is ~67.6 pixels. A full-row `sample-cv-dialog` cell is orders of magnitude larger, so the ratio **alone** would swallow a +2px margin on a product `<p>`.
- `maxDiffPixels: 64`. Absolute cap, just under that 264×128 ratio budget. Playwright **1.63.0** (`playwright-core` `compareImages`) combines the two as **`Math.min(maxDiffPixels, width × height × maxDiffPixelRatio)`** — both must pass; the stricter budget wins. On every harness cell that min is **64**.
- `threshold: 0.1` (pixelmatch YIQ, per pixel). Playwright’s default is `0.2`, which treats `#276389` → `#4384a8` as the same color (QA #91). `0.1` is the top of the 0.05–0.1 band that fails that token shift without counting Roboto Flex fringe as a full-pixel change. Do not raise it if a cell oscillates — investigate the render.

Calibration (Ubuntu 24.04 + Playwright 1.63 Chromium, after this regen): three full 144-cell compares passed, and a fourth run with `maxDiffPixels: 0` and `maxDiffPixelRatio: 0` also passed — **observed max mismatch 0**. 64 is headroom under the 264×128 ratio budget (≈67.6), not a measured noise floor. Raise only with evidence of antialias above ~32; do not drop the absolute knob.

A real color, padding, or product-`<p>` margin change must fail. The negative test applies three subtle mutations and asserts a **pixel-diff** message (`pixels … different` / `ratio`), not a missing baseline or a timeout:

1. `--accent: #4384a8` on `btn-primary--default--light`
2. `+1px` padding on `.chip-btn` in `chip-btn--default--light` (`1px calc(0.75rem + 1px)`)
3. `+2px` `margin-top` on `.sample-cv-dialog p` in the wide cell `sample-cv-dialog--default--light`

### Chrome vs cell interior

Harness stylesheets (`page.css`, `grid.css`, `forced-hover.css`) must not style descendants of `.harness-cell__body` except specimen hooks that carry `[data-harness-state]` or `[data-harness-component]` (forced hover/focus, in-cell dialog containment). Page chrome uses `harness-page__*` classes — **not** `.harness-page p` / `h1` / `fieldset` / `legend`, which leaked `margin` and `letter-spacing` into product `<p>` (Uno utilities lost on specificity 0,1,1 vs 0,1,0). `.harness-cell__caption` does not set `letter-spacing`; the previous `1px` never applied under that leak. A unit test fails if a chrome selector can match inside `.harness-cell__body`.

Baselines are generated on **Ubuntu 24.04 + Playwright 1.63.0 Chromium** (same family as the CI `e2e` job, pinned to `ubuntu-24.04`). If a machine is not Ubuntu 24.04, regenerate inside `mcr.microsoft.com/playwright:v1.63.0-noble`.

`bun run test:e2e:visual:sheet` builds `e2e/harness-visual-contact-sheet.png` (labeled 8-column grid of the 144 Linux PNGs, `height: auto` so tall cells keep their ratio). CI uploads that sheet plus light / dark / paper-sheet samples. On a visual failure CI also uploads `playwright-report/` (HTML reporter) and `test-results/` (expected / actual / diff).

### Updating the baseline

See the [baseline strategy](#baseline-strategy) for the workflow.

1. **Maintainer / CI:** Open **Actions → Baseline regen** and choose a branch other than `main`. The Ubuntu 24.04 job writes the changed `*-linux.png` files. The maintainer creates and applies the `baseline-update` label.
2. **Local:** On Ubuntu 24.04 or in `mcr.microsoft.com/playwright:v1.63.0-noble`, run:

```bash
bun run test:e2e:visual:update
```

Open the HTML report or inspect `git diff --stat e2e/harness-visual.spec.ts-snapshots/`. Review each PNG and accept intentional changes. The spec skips macOS and Windows.

The negative test in the visual spec verifies that the comparison detects intentional mutations.

Taller full-row sections (StudioNav, TemplatePicker, and open SampleCvDialog) shift the vertical position of later cells. Chromium can rasterize the later cells at a different subpixel position. Those PNGs were regenerated on Ubuntu 24.04 after checking that the UI was the same. Cells above the first changed section stayed byte-identical.

### Baseline strategy

[ADR 004](../decisions/004-checkpoint-fase-0.md) records Jordy’s approval on October 20, 2026 at 09:04 BRT.

| Workflow           | File                                   | Trigger                        | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------ | -------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **e2e**            | `.github/workflows/ci.yml`             | Every PR                       | Compares 144 Linux PNGs on Ubuntu 24.04.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **baseline-regen** | `.github/workflows/baseline-regen.yml` | Maintainer `workflow_dispatch` | **regen** runs `--update-snapshots` with `contents: read` and uploads the Linux PNGs. **commit** uses a clean checkout with `contents: write`, revalidates the branch, retrieves the artifact in `$RUNNER_TEMP/regen`, and copies regular files matching `^[a-z0-9-]+-linux\.png$` and the PNG signature to the snapshot directory. It commits using `--no-verify` and pushes last. The commit job runs independently of branch code and excludes `main`. |

- Regenerate only changed PNGs from the Linux job. Check subpixel shifts before accepting a whole-suite diff.
- Harness cell dimensions and positions use integer pixels in `src/lib/harness/grid.css` and `page.css`. The spec checks integer `getBoundingClientRect` coordinates and overflow on all sides. Unit tests reject relative units and fractional dimensions in the harness CSS. Runtime snapping, dynamic styles, and `calc-size` are outside this strategy.
- GitHub dispatches the workflow when its YAML exists on `main`. A feature-branch `gh workflow run --ref` returns HTTP 404 before that. After merge, dispatch on a disposable branch using `-f branch=<review-branch>`, then remove the branch.
- A push using `GITHUB_TOKEN` leaves CI idle. Run **CI** with `workflow_dispatch` on the same branch, or push an empty commit with a personal access token.
- The maintainer creates the `baseline-update` label in GitHub settings and applies it to regeneration PRs.
- The full snapshot bot is tracked under **U-F4-6**.
- ADR 004 places the **WebKit baseline** after U-F2-2 and before Phase 3. Chromium Linux is the existing baseline.

### Pending coverage for U-F0-5

Original QA checklist from #90:

1. **Brazilian Portuguese:** add localized states for StudioNav, StudioLangToggle, ThemeToggle, NoticeRegion (Dismiss / Dispensar), pickers, SampleCvDialog, fields, and buttons.
2. **Long text:** long notices, field and chip labels, and template names, plus a narrow StudioNav.
3. **Focus states:** both pickers, TemplatePreview, SampleCvDialog close, NoticeRegion dismiss, and LetterEditor.
4. **Selected states:** picker options, `chip-btn-active`, the active StudioNav route, and the selected StudioLangToggle locale.
5. **ThemeToggle:** fixtures for all three preferences (system, light, and dark).
6. **NoticeRegion:** caution tone and stacked notices.
7. **Reduced motion:** static BusyBar and an immediate dialog transition.
8. **Widths below 640px:** check the hidden ThemeToggle label.
9. **Disabled state:** TemplatePicker, if supported.
10. **RTL:** outside the English and Brazilian Portuguese locale scope.
11. **Additional variants:** vertical StudioNav and remaining BrandMark and BrandLockup sizes.

The original QA backlog also tracked the production bundle, fixed cell inventory, animation freezing, and local fonts.

---

## Criteria (from U-F0-7a)

- Synthetic fixtures only — no personal data, no live keys.
- Product components are imported, not copied.
- Axe serious/critical stays on the component PR (U-F0-7a helper) and on `AXE_PAGE_ROUTES`. This page is listed in `AXE_EXCLUDED_SURFACES` (`dev-harness`).
- The harness grid test still runs `axe.run` on all 144 cells. Known product findings are named exceptions (U-F0-8); a new node or an orphan selector fails.
- New component PRs add a row to `HARNESS_COMPONENTS` and a branch in `HarnessSpecimen.svelte`.

---

## Grid accessibility (U-F0-8)

`HarnessGrid.svelte.test.ts` scans the full grid with `partitionAxeViolations` (helper from #87). `QA-AXE-004` (LetterEditor `aria-label` on the TipTap contenteditable) and `QA-AXE-005` (BusyBar `aria-label` on the progressbar) are fixed in the product components. Remaining named findings:

| Id         | Rule                          | Cells / nodes                                                                                          | Follow-up |
| ---------- | ----------------------------- | ------------------------------------------------------------------------------------------------------ | --------- |
| QA-AXE-002 | `label-content-name-mismatch` | TemplatePreview default and hover plus TemplatePicker default preview across three themes (nine nodes) | U-F0-8    |

---

## Tests

```bash
bun run test src/lib/harness
bun run test:component -- --run src/lib/harness/HarnessGrid.svelte.test.ts
bun run test:e2e:visual
```

1. Route is 404 when `!dev`.
2. Every matrix cell is in the document with the data-attributes above.
3. Existing `outline-variant` and `color-mix` lints still scan `src/`.
4. 144 Linux PNGs match. `--accent: #4384a8` on `btn-primary--default--light`, +1px padding on `chip-btn--default--light`, and +2px margin on a `<p>` in `sample-cv-dialog--default--light` fail with a pixel-diff (not a missing snapshot).
