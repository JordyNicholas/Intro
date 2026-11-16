# Tokens Material 3 (U-F2-1)

Acompanhamento do gerador em `scripts/gen-m3-tokens.mjs`. O CSS
`src/lib/theme/m3-tokens.generated.css` é importado em `src/routes/+layout.svelte`. Aliases em `src/app.css` (`--canvas` → `--md-sys-color-surface`, …). `--rule` → `--md-sys-color-outline` (borda funcional). `--intro-caution` → `tertiary` (U-F2-2c).
Semente: `#1e4d6b`. SchemeTonalSpot, contraste **0**. Sem overrides de marca.

Shape scale is **static** in `src/app.css` (not the color generator):
`--md-sys-shape-corner-extra-small` 4dp, `small` 8dp, `medium` 12dp,
`large` 16dp, `extra-large` 28dp, `full` pill. Buttons/chips/file-btn use
`full`; fields use `extra-small`; notices use `medium`; dialogs use
`extra-large`. `.paper-sheet` and `.letter-editor-surface` stay square.

Motion and state-layer tokens are also **static** in `src/app.css`:
`--md-sys-motion-easing-standard` / `emphasized` / `emphasized-decelerate` /
`emphasized-accelerate`, durations `short1`–`short4`, `medium1`–`medium4`,
`long1`–`long4`, and state-layer opacities hover `0.08`, focus/pressed `0.10`,
dragged `0.16`. Components use these custom properties (no leftover 150/200ms
beziers). `prefers-reduced-motion` still zeros animation/transition duration.
Route and wizard shared-axis X animations use `medium2` + emphasized
accelerate/decelerate. Non-interactive stepper / `.wizard-steps__item` have no
state layer.

Companions: [STACK.md](../design/STACK.md) · [branding.md](./branding.md) · ADR
[003](../decisions/003-material-3-padrao.md) (S6: uma linha `color-mix` no
Q-F0-T + ressalvas leves do #79).

---

## Paper: hex fixos, não cópia do tema claro

O plano v3.8 §2.2 (fora deste repositório) dizia que os tokens paper seriam
copiados do **esquema claro gerado**. O gerador **não** faz isso.

`--intro-paper-*` são os hex atuais de `.paper-sheet` em `src/app.css` (superfície
do currículo, sempre clara). O teste compara `.paper-sheet` × esses tokens. A
aparência do documento não muda.

U-F2-2(a) deve tratar igualdade paper × tema claro gerado como **não aplicável**.

---

## Contraste opcional (alto contraste)

O 3º argumento de `SchemeTonalSpot` (nível de contraste HCT) fica em **0** no
artefato commitado. O gerador aceita `--contrast <n>` só com `--stdout` ou
`--report-stdout`, para experimentação; não grava por cima do CSS canônico.

`--contrast` é validado no intervalo **−1…1** (erro claro fora disso). Alto
contraste **não** entra neste item (plano: opcional `[I]`). Sem segundo esquema
no app.

**Se** alto contraste entrar no app (nível ≥ 1), os pisos sobem: texto **≥ 7:1**
(WCAG AAA). Outline permanece ≥ 3:1. O teste `--contrast 1` verifica os pares
de texto contra 7:1 e reporta os números se algum falhar. O relatório
experimental com `--contrast 1` usa o piso 7 no rótulo.

### `--contrast 0.5` piora container/fixed

O nível 0,5 **não** é “um pouco mais de contraste”. No claro, os pares
`on-*-container` / `*-container` e `on-*-fixed` / `*-fixed` **caem** de ≈ 7,26
para ≈ **5,19**. Mínimo medido (semente `#1e4d6b`, MCU 0.4.0, WCAG 2.x):

| Par (claro)                                      | Contraste 0 | Contraste 0,5 |
| ------------------------------------------------ | ----------: | ------------: |
| `on-tertiary-container` / `tertiary-container`   |       7,286 |     **5,178** |
| `on-secondary-container` / `secondary-container` |       7,225 |         5,191 |
| `on-primary-container` / `primary-container`     |       7,264 |         5,197 |

Não tomar 0,5 como melhoria. Continua experimental (só stdout).

---

## `--intro-caution` + container (U-F2-2c)

`--intro-caution` → `tertiary`; `--intro-caution-container` → `tertiary-container`.
Paper continua `--intro-paper-caution` (hex fixo). Não entra no gerador.

---

## Relatório de contraste

Tabela gerada (não editar): [`m3-contrast.generated.md`](./m3-contrast.generated.md).
Regenerar com `bun run gen:m3-tokens`.

Listas de pares: fonte única `src/lib/theme/m3-contrast-pairs.ts` (script e
teste). O rótulo `exceção (escuro)` em `outline` / `surface-variant` só aparece
quando o claro passa e o escuro não (`lightOk && !darkOk`).

---

## R10: `outline-variant` só decorativo

Lint em `src/lib/theme/outline-variant-lint.test.ts` (Vitest; não há stylelint
no repo). Varre `src/**/*.{svelte,css,ts}` e `uno.config.ts`. Falha se
`--md-sys-color-outline-variant` (ou alias equivalente: `outline-variant`,
`divider` quando mapeado no Uno) for usado em `border` / `outline` / `ring` /
`divide` fora da **allowlist comentada** de divisores. Mapeamento do nome
genérico `rule` → `outline-variant` também falha.

O app importa o CSS gerado (U-F2-2). `--rule` **não** mapeia para
`outline-variant` (R10). Bordas funcionais usam `outline`.

O lint cobre também `color-mix(…outline-variant…)` em `border`/`outline`, classes
Uno arbitrárias `border-[…]` / `ring-[…]` / `outline-[…]` (e o prefixo de tipo
`[color:var(…)]`), `box-shadow` como anel de foco, `style:border-color`,
`style.borderColor`, `style.setProperty('border-color'|outline|stroke)`, `stroke`
SVG e variável intermediária (`--rule: var(--md-sys-color-outline-variant)` usada
em borda). Em `.svelte` só entram atributos `class`/`style`, blocos `<style>` e
`{expressões}` — texto corrido do conteúdo não.

**Allowlist (L1 + M1/M3/M4):** arquivo + **elemento** + **linha** + **propriedade**

- token **exatos**. `border-t` decorativo num `<hr>` da linha X não libera
  `border-b` na mesma classe nem `border-t` noutro elemento (ex.: `<button>`).
  `line` é a linha do **token** (não a do elemento, se o `class` quebra em várias
  linhas). Em CSS, `element` é o **seletor** (ex.: `.row`), não a tag. Uma entrada
  libera **uma** ocorrência: dois `<hr>` idênticos na mesma linha pedem duas
  entradas. Exceção cujo alvo sumiu, ou cujo arquivo não existe / está fora do
  conjunto varrido (`src/**/*.{svelte,css,ts}` + `uno.config.ts`), falha como órfã
  (`Remova ou atualize a exceção`).

**Aliases (L3):** classes como `border-outline-variant` / `border-divider` vêm só
de `theme.colors` em `uno.config.ts`. `shortcuts` não geram alias (um atalho
`secret: 'border-outline-variant'` não faz `border-secret` falhar). O arquivo do
Uno ainda é varrido: um shortcut que escreva a classe literal no próprio config
continua visível.

**`box-shadow` (L2 + M2):** cada **camada** (vírgula de nível superior, parênteses
preservados) é classificada à parte. Anel de foco se estiver em `:focus` /
`:focus-visible` **ou** for spread sem blur (`0 0 0 Npx`) — falha. Elevação
(`Y ≠ 0`, ou blur sem spread) é decorativa e **não** conta como borda funcional.
`0 1px 2px …, 0 0 0 2px var(--md-sys-color-outline-variant)` falha pela 2ª
camada. Caso ambíguo (blur e spread juntos, ou comprimentos ilegíveis) trata
como anel; pode ir para a allowlist explícita.

**`setProperty` (M5):** nome em literal (`'border-color'`, `` `outline` `` sem
`${}`) resolve estaticamente — borda falha, `color`/`background` passam. Nome
em template com `${}`, variável, ou custom property (`--edge`) é **suspeito**:
falha; allowlist com `property: 'setProperty'`.

**ThemeToggle** (`src/lib/components/studio/ThemeToggle.svelte` L121):
`border: color-mix(… var(--rule) …)` num `<button>`. Hoje `--rule` ainda é hex
em `src/app.css`, então o lint **não aponta**. Não entra na allowlist
decorativa: é borda funcional. Quando U-F2-2 mapear `--rule` →
`outline-variant`, este uso passa a falhar e deve ir para `outline` (já na
tabela abaixo). App intocado.

### Reclassificação proposta do `--rule` atual

Não muda o app. Quando U-F2-2 mapear tokens, `--rule` **não** deve ir inteiro
para `outline-variant`. Proposta (WCAG 1.4.11):

| Classe                                                                        | Usos atuais (arquivos)                                                                                                                                                                                                                                                                                                                                                                   | Destino M3                                                                            |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Decorativo** (divisor de seção/lista: `border-t/b`, `divide-y`, `border-y`) | `src/routes/+page.svelte` L90; `src/routes/app/+page.svelte` L61, L95, L116; `src/routes/app/applications/[id]/+page.svelte` (vários `border-t` / `divide-y`); `src/routes/app/applications/new/+page.svelte`; `src/routes/app/templates/+page.svelte`; `src/routes/setup/ai/+page.svelte` L520+ (`divide-y divide-rule`); `src/routes/app/profile/+page.svelte` (`border-t/b` internos) | `outline-variant` / `divider` (allowlist R10)                                         |
| **Decorativo** (chrome: linha de header/nav, recuo de nota)                   | `src/routes/+layout.svelte` L104 (`header` `border-b border-rule`); `src/lib/components/studio/StudioNav.svelte` L60, L68; `src/app.css` L233 (`.status-note` `border-left`)                                                                                                                                                                                                             | `outline-variant`                                                                     |
| **Decorativo** (estado vazio tracejado; texto já explica)                     | `src/routes/app/applications/[id]/+page.svelte` L1057, L1066, L1127, L1136 (`border-dashed border-rule/80`)                                                                                                                                                                                                                                                                              | `outline-variant`                                                                     |
| **Decorativo / contêiner** (borda de painel que não identifica controle)      | `src/routes/app/profile/+page.svelte` (cards `border border-rule/70 p-5`); `src/lib/components/cv/SampleCvDialog.svelte` L89, L98 (`.panel`, `.paper`); `src/app.css` L307 (`.notice`); `src/routes/setup/ai/+page.svelte` L839 (`<pre>` de detalhe)                                                                                                                                     | `outline-variant` se fundo/sombra já separa                                           |
| **Decorativo** (chip estático `<li>`, não interativo)                         | `src/routes/app/applications/[id]/+page.svelte` L757 (`border border-rule/70` em metadados)                                                                                                                                                                                                                                                                                              | `outline-variant`                                                                     |
| **Funcional** — migrar para `outline`                                         | `src/routes/setup/ai/+page.svelte` **L428 e L441**: `<button class="border-0 border-b border-rule … hover:border-b-accent">` (a borda inferior é o único limite do controle)                                                                                                                                                                                                             | `--md-sys-color-outline`                                                              |
| **Funcional** — migrar para `outline`                                         | `src/lib/components/studio/ThemeToggle.svelte` L121: `button.theme-toggle` com `border: 1px solid color-mix(… var(--rule) …)`                                                                                                                                                                                                                                                            | `--md-sys-color-outline`                                                              |
| **Funcional** se interativo                                                   | `src/lib/components/cv/TemplatePreview.svelte` L56–64 (`<button class="template-preview">`) + L78 (`border: 1px solid var(--rule)`). A miniatura estática (L66) é contêiner.                                                                                                                                                                                                             | `outline` no botão; `outline-variant` no estático                                     |
| **Avaliar** (U-F2-11)                                                         | `src/app.css` L218 (`.wizard-steps__bar { background: var(--rule) }`) — gráfico de **estado**, não borda; há texto «Passo N»                                                                                                                                                                                                                                                             | não é R10 (não é border/outline/ring)                                                 |
| **Avaliar**                                                                   | `src/lib/components/LetterEditor.svelte` L138: `div role="toolbar"` `border border-rule` — contêiner de controles; os botões internos já usam `chip-btn-active` (`border-accent`)                                                                                                                                                                                                        | provavelmente `outline-variant` no contêiner se os controles tiverem o próprio limite |

Atalhos Uno (`btn-primary`, `chip-btn`, `field-input`) já usam `border-accent` /
`:focus-visible:outline-accent`, **não** `rule` (`uno.config.ts` L30–41;
`shared-controls.test.ts` afirma `not.toContain('border-rule')`).

---

## Locks: Bun vs `package-lock.json` (Eng)

Gerente oficial: **Bun** (`AGENTS.md`, `STACK.md`; CI and Tauri: `bun install --frozen-lockfile` / `bun run`).
The residual root `package-lock.json` (legacy npm) was removed. Product install
is `bun.lock` only. `legacy/letter-studio/` keeps its own npm lock.

---

## Gate Q-F0-T — `color-mix` (**dono: QA**)

Checklist do gate: ADR
[003](../decisions/003-material-3-padrao.md) (secção Gate Tauri / Q-F0-T). Item da
auditoria estática de CSS (alvo Safari 16.0 / webkit2gtk 2.36):

- `color-mix()` é **Safari 16.2+** (ausente em 16.0 e 16.1).
- Washes `--intro-paper-*-wash` no CSS gerado são **hex sRGB** pré-calculados
  (custom property não tem fallback de cascata). Declarações `color-mix` no app
  levam uma linha sólida imediatamente antes (mesmo property), ou um bloco
  `@supports` que testa `color-mix` (não `@supports not`). Custom property com
  `color-mix` falha o teste mesmo com declaração anterior. Fallbacks de
  propriedade direta usam `var()` do tema quando um hex claro quebraria no
  escuro. O véu do diálogo usa `--backdrop` (hex com alfa por tema).
- O teste varre `.css`, markup `.svelte` (`style=`, classes Uno) e `.ts`
  (`setProperty`). `mixSrgbHex` vive em `scripts/mix-srgb.mjs` (sem MCU).
- Suporte no WebKitGTK 2.36 do Ubuntu 22.04: **não verificado**.

`.gitattributes`: o CSS gerado **e** o relatório
`docs/reference/m3-contrast.generated.md` são `linguist-generated` com `eol=lf`.
