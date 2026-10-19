# Visual harness — `/dev/harness`

**Status:** Dev-only (U-F0-7b). 404 in production and Tauri release.  
**Companions:** [`../testing.md`](../testing.md) · [`ux-conventions.md`](./ux-conventions.md) · U-F0-7a (#87)

A page that mounts the **real v1 components** in every applicable state × theme so QA can walk a fixed script and U-F0-5 can pin a baseline later. It does **not** import generated M3 tokens and does not change product visuals.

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

## Pendências para U-F0-5

Lista do QA do #90 — não entra neste PR:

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
```

1. Route is 404 when `!dev`.
2. Every matrix cell is in the document with the data-attributes above.
3. Existing `outline-variant` and `color-mix` lints still scan `src/`.
