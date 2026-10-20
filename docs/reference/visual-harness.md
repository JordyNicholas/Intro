# Visual harness — `/dev/harness`

**Status:** Dev-only grid (U-F0-7b) + Linux visual baseline (U-F0-5). 404 in production and Tauri release.  
**Companions:** [`../testing.md`](../testing.md) · [`ux-conventions.md`](./ux-conventions.md) · U-F0-7a (#87)

A page that mounts the **real v1 components** in every applicable state × theme so QA can walk a fixed script and Playwright can pin a PNG per `[data-harness-cell]`. It does **not** import generated M3 tokens and does not change product visuals.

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

Wide product layouts clip in a 264px `minmax(16rem, 1fr)` cell. **StudioNav** (all 9), **TemplatePicker** default (3), and open **SampleCvDialog** (3) take `grid-column: 1 / -1` (`data-harness-span="row"`). The open dialog cell is **892px** tall (`overflow: visible`, no `inset: 0` clip). Default **LetterTemplatePicker** is **412px**. Those two heights grew when chrome stopped zeroing product `<p>` margin/tracking. Product components are unchanged. The spec fails if any cell’s content `scrollWidth` / `scrollHeight` exceeds the cell `clientWidth` / `clientHeight`; exceptions must be named with a reason (`HARNESS_OVERFLOW_EXCEPTIONS`).

Playwright settings (spec + `playwright.config.ts`):

- `animations: 'disabled'`
- `reducedMotion: 'reduce'`
- viewport **1280×800**
- `caret: 'hide'`
- `scale: 'css'`
- `document.fonts.ready` after load (Newsreader Variable from `@fontsource-variable/newsreader`, no network)
- non-localhost requests aborted
- snapshot path `{arg}-{platform}{ext}` under `e2e/harness-visual.spec.ts-snapshots/` (Linux only; other OS skip)
- `expect.soft` in the 144-cell loop so one mismatch still reports the rest

**Tolerance (three knobs):**

- `maxDiffPixelRatio: 0.002` (0.2%). Newsreader Variable on Linux Chromium can shift a few antialiased fringe pixels. A 264×128 cell is 33 792 pixels; 0.2% is ~67.6 pixels. A full-row `sample-cv-dialog` cell is orders of magnitude larger, so the ratio **alone** would swallow a +2px margin on a product `<p>`.
- `maxDiffPixels: 64`. Absolute cap, just under that 264×128 ratio budget. Playwright **1.63.0** (`playwright-core` `compareImages`) combines the two as **`Math.min(maxDiffPixels, width × height × maxDiffPixelRatio)`** — both must pass; the stricter budget wins. On every harness cell that min is **64**.
- `threshold: 0.1` (pixelmatch YIQ, per pixel). Playwright’s default is `0.2`, which treats `#1e4d6b` → `#3a6a8a` as the same color (QA #91). `0.1` is the top of the 0.05–0.1 band that fails that token shift without counting Newsreader fringe as a full-pixel change. Do not raise it if a cell oscillates — investigate the render.

Calibration (Ubuntu 24.04 + Playwright 1.63 Chromium, after this regen): three full 144-cell compares passed, and a fourth run with `maxDiffPixels: 0` and `maxDiffPixelRatio: 0` also passed — **observed max mismatch 0**. 64 is headroom under the 264×128 ratio budget (≈67.6), not a measured noise floor. Raise only with evidence of antialias above ~32; do not drop the absolute knob.

A real color, padding, or product-`<p>` tracking change must fail. The negative test applies three mutations and asserts a **pixel-diff** message (`pixels … different` / `ratio`), not a missing baseline or a timeout:

1. `--accent: #3a6a8a` on `btn-primary--default--light`
2. `+1px` padding on `.chip-btn` in `chip-btn--default--light` (`1px calc(0.75rem + 1px)`)
3. **One** `<p>` in the wide cell `sample-cv-dialog--default--light`: `.sample-cv-dialog p.text-xs` (the Sample kicker) with extra `letter-spacing`. The e2e asserts the reported pixel count is **100–1778**, which is above `maxDiffPixels: 64` and far below a full-cell shift.

### Chrome vs cell interior

Allowlist: every selector in `page.css`, `grid.css`, and `forced-hover.css` must have a `.harness-*` class on the **subject**. The test fails for `.paper-sheet p`, `[data-harness-theme] p`, `[data-harness-cell] p`, `*`, `div p`, any selector with `[data-harness-state]` or `[data-harness-component]`, and the same leaks nested in `@layer` / `@container`. Data attributes stay on the DOM for QA; cell heights use `harness-cell--h-*` classes. Hover/focus/dialog containment uses pin classes (`harness-pin-hover`, `harness-pin-focus`, `harness-pin-contained`) stamped onto the product node — not descendant CSS from the cell.

`.harness-page` still uses `font-size: 16px; line-height: 20px; letter-spacing: 0` for **page chrome**. `.harness-cell__body` resets inheritable font properties to match `body` in `app.css` (`line-height: 1.55`, `letter-spacing: 0.005em`, `font-family: var(--font-serif)`), so specimens inherit like the product. The integer-px linter allows those two body values only on `.harness-cell__body`.

This regen changed **48 / 144** Linux PNGs: text-heavy specimens (StudioNav, pickers, dialog, letter editor, notice, field-input error, paper-sheet lang/preview) pick up `line-height: 1.55` / `0.005em` tracking instead of the page chrome `20px` / `0`. Compact controls (buttons, brand, busy-bar, most toggles) were unchanged.

Baselines are generated on **Ubuntu 24.04 + Playwright 1.63.0 Chromium** (same family as the CI `e2e` job, pinned to `ubuntu-24.04`). If a machine is not Ubuntu 24.04, regenerate inside `mcr.microsoft.com/playwright:v1.63.0-noble`.

`bun run test:e2e:visual:sheet` builds `e2e/harness-visual-contact-sheet.png` (labeled 8-column grid of the 144 Linux PNGs, `height: auto` so tall cells keep their ratio) and `e2e/harness-visual-contact-sheet.manifest` (sha256 of each input PNG). A unit test fails if the manifest does not match the current `*-linux.png` set. After regenerating cell PNGs, run the sheet script again. CI uploads that sheet plus light / dark / paper-sheet samples. On a visual failure CI also uploads `playwright-report/` (HTML reporter) and `test-results/` (expected / actual / diff).

### Atualizar a baseline

Dois caminhos (ver [estratégia](#estratégia-de-baseline)):

1. **Mantenedor / CI:** Actions → Baseline regen → branch de destino (≠ `main`). O job ubuntu-24.04 escreve só as `*-linux.png` que mudaram. O PR leva o label `baseline-update` (o mantenedor cria o label).
2. **Local** (Ubuntu 24.04, ou `mcr.microsoft.com/playwright:v1.63.0-noble`):

```bash
bun run test:e2e:visual:update
```

Abra o relatório HTML (ou `git diff --stat e2e/harness-visual.spec.ts-snapshots/`) e revise **cada** PNG. Aceite só mudanças visuais intencionais. Não regenerar no macOS/Windows — essas plataformas pulam o spec.

A negative proof lives in the same file: if that test starts passing, the screenshots are no longer sensitive.

Taller full-row sections (StudioNav, TemplatePicker, open SampleCvDialog) shift the document Y of cells below them. Chromium then rasterizes those later cells at a new subpixel origin (1px height or antialias). Those PNGs were regenerated on Ubuntu 24.04 after confirming the UI did not change. Cells above the first taller section stayed byte-identical.

Pendências 1–11 below stay open (lang, long text, extra focus, selected/active, ThemeToggle prefs, caution/stack, reduced-motion cells, &lt;640px, disabled pickers, RTL N/A, StudioNav vertical / Brand sizes). They are not new PNGs in this PR.

### Estratégia de baseline

Registrada no [ADR 004 (U-F0-12)](../decisions/004-checkpoint-fase-0.md) (Jordy, 20/10/2026 09:04 BRT). Dois workflows:

| Workflow           | Arquivo                                | Quem                                    | O quê                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------ | -------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **e2e**            | `.github/workflows/ci.yml`             | todo PR                                 | Compara as 144 `*-linux.png` no ubuntu-24.04. Não escreve.                                                                                                                                                                                                                                                                                                                                                                    |
| **baseline-regen** | `.github/workflows/baseline-regen.yml` | **só mantenedor** (`workflow_dispatch`) | Job **regen** (`contents: read`) roda `--update-snapshots` na branch e sobe só `*-linux.png`. Job **commit** (`contents: write`) checkout limpo, revalida o input, baixa o artefato em `$RUNNER_TEMP/regen`, copia só PNG regulares (`^[a-z0-9-]+-linux\.png$` + assinatura) para `e2e/harness-visual.spec.ts-snapshots/`, `commit --no-verify`; **não** executa código da branch. Push no último passo. **Nunca na `main`**. |

- A regra **só as PNGs que o job Linux mudar** está em vigor (deixou de ser proposta). Não regenerar o conjunto inteiro por deslocamento de subpixel.
- Células do harness em **px inteiros** no CSS importado (`src/lib/harness/grid.css`, `page.css`): largura, altura e posição. Sem `calc-size`, sem `<style>` injetado, sem snap em tempo de execução. O spec exige `getBoundingClientRect` inteiro (x/y/width/height). Um teste unitário falha se o CSS do harness tiver `rem`, `em`, `%` ou valor fracionário em medidas. O spec também falha se o conteúdo transbordar à esquerda / ao topo / à direita / embaixo.
- O GitHub só despacha este workflow depois que o YAML está na `main`. Antes disso, `gh workflow run --ref` devolve HTTP 404. Sem `on:` extra: depois do merge, rode numa branch descartável (`-f branch=<não-main>`) e apague-a.
- Um push com o `GITHUB_TOKEN` **não** dispara o CI. Depois do regen, rode o workflow **CI** via `workflow_dispatch` na mesma branch (Actions → CI → Run workflow) ou um commit vazio com PAT pessoal.
- Label `baseline-update` no PR das PNGs. O **mantenedor cria** o label no GitHub (Settings → Labels). Este repo não o cria por API.
- **Bot completo** de snapshots fica no **U-F4-6**.
- **Baseline WebKit** depois do U-F2-2 e antes da Fase 3. Até lá o conjunto é Chromium Linux (este U-F0-5).

Local: `bun run test:e2e:visual:update` no Ubuntu 24.04 (ou `mcr.microsoft.com/playwright:v1.63.0-noble`).

---

## Pendências para U-F0-5

Lista do QA do #90 — ainda não cobertas por células extras:

1. **pt-BR** — nenhuma célula em PT. Dimensão `lang` (en/pt-BR) ao menos para StudioNav, StudioLangToggle, ThemeToggle, NoticeRegion (Dismiss/Dispensar), pickers, SampleCvDialog, field/btn.
2. **Texto longo** — notice com mensagem longa, label de field e chip longos, nome de template longo, StudioNav estreito.
3. **Foco faltando** — pickers, TemplatePreview, fechar do SampleCvDialog, dispensar do NoticeRegion, LetterEditor.
4. **Selecionado/ativo** — item selecionado vs não nos pickers, `chip-btn-active`, rota atual no StudioNav, idioma atual no StudioLangToggle.
5. **ThemeToggle** — as 3 preferências (system/light/dark) como estados fixos.
6. **NoticeRegion** — tom `caution` e avisos empilhados.
7. **Reduced-motion** — BusyBar estático e diálogo sem fade.
8. **Largura &lt;640px** — o label do ThemeToggle some.
9. **Disabled** — no TemplatePicker, se existir no componente.
10. **RTL** — N/A (só en/pt-BR).
11. **StudioNav vertical e os outros tamanhos de BrandMark/BrandLockup**.

Também no backlog do QA (não bloqueante): chunk do harness no bundle de produção; snapshot fixo da contagem de células; congelar animações na baseline; confirmar fontes locais.

---

## Criteria (from U-F0-7a)

- Synthetic fixtures only — no personal data, no live keys.
- Product components are imported, not copied.
- Axe serious/critical stays on the component PR (U-F0-7a helper) and on `AXE_PAGE_ROUTES`. This page is listed in `AXE_EXCLUDED_SURFACES` (`dev-harness`).
- The harness grid test still runs `axe.run` on all 144 cells. Known product findings are named exceptions (U-F0-8); a new node or an orphan selector fails.
- New component PRs add a row to `HARNESS_COMPONENTS` and a branch in `HarnessSpecimen.svelte`.

---

## Axe no grid (U-F0-8)

`HarnessGrid.svelte.test.ts` scans the full grid with `partitionAxeViolations` (helper do #87). Do **not** fix these product components in this PR.

| Id         | Rule                          | Células / nós                                                                         | Follow-up |
| ---------- | ----------------------------- | ------------------------------------------------------------------------------------- | --------- |
| QA-AXE-002 | `label-content-name-mismatch` | TemplatePreview default/hover e o preview do TemplatePicker default × 3 temas (9 nós) | U-F0-8    |
| QA-AXE-004 | `aria-input-field-name`       | LetterEditor default/empty × 3 temas (6 nós TipTap)                                   | U-F0-8    |
| QA-AXE-005 | `aria-progressbar-name`       | BusyBar loading × 3 temas (3 nós)                                                     | U-F0-8    |
| QA-AXE-006 | `color-contrast`              | `field-input--error--dark` (label) e `chip-btn--error--dark`                          | U-F0-8    |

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
4. 144 Linux PNGs match. `--accent: #3a6a8a` on `btn-primary--default--light`, +1px padding on `chip-btn--default--light`, and extra tracking on **one** `<p>` in `sample-cv-dialog--default--light` fail with a pixel-diff of 100–1778 px (not a missing snapshot). The contact-sheet manifest matches the 144 Linux PNGs.
