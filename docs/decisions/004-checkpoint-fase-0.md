# Checkpoint da Fase 0 (U-F0-12)

**Status:** Aceito  
**Data:** 2026-10-20  
**Item:** U-F0-12 (plano vigente de migração Intro → Material 3; totais UX caminho A: v3.8)  
**Companions:** [ADR 003](./003-material-3-padrao.md) · [`../reference/visual-harness.md`](../reference/visual-harness.md)

Só documentação. Nada em `src/`, testes, CI ou dependências.

**Aprovação:** Jordy, **diretamente no chat do especialista UX**, numa resposta escrita de próprio punho, **20/10/2026 09:04 BRT:** "Aprovo o checkpoint U-F0-12 com as três recomendações".

---

## Contexto

O plano pede, ao fim da Fase 0, reestimar com a velocidade real e confirmar a estratégia de baselines (por componente, dois motores, custo do bot) **antes** de importar tokens no app (U-F2-2). Este ADR registra essa aprovação. O checkpoint é **parcial**: vários itens da Fase 0 ainda não têm entrega verificada.

A baseline Linux Chromium das 144 células está em `main` ([#91](https://github.com/JordyNicholas/Intro/pull/91), merge **20/10/2026 00:11 BRT**). Q-F0-T ainda não rodou o roteiro manual Tauri/WebKit.

---

## Decisão

Três recomendações, aceitas na aprovação acima:

1. **Esforço UX caminho A:** manter **196,55 d** (plano v3.8 [E]). Faixa de acompanhamento **±25%** (147,41–245,69 d). Não é reescrita do total do plano. O **lado de cima** da faixa ficou **mais provável**: houve retrabalho em **10 de 24** rodadas de QA e o U-F2-1 virou **6 PRs** (recomendação **A1** do checkpoint).
2. **Baseline WebKit:** depois do **U-F2-2** e **antes da Fase 3**. Chromium Linux permanece o conjunto atual.
3. **Regeneração e bot:** antes do U-F2-2, **regeneração mínima via CI** e **células do harness em px inteiros**. A regeneração mínima é disparada **só por mantenedor** (`workflow_dispatch` em [`.github/workflows/baseline-regen.yml`](../../.github/workflows/baseline-regen.yml)), roda no **ubuntu-24.04** e usa o label `baseline-update`. **O mantenedor cria** esse label no GitHub (Settings → Labels); este repo **não** o cria por API. Dois jobs: **regen** (`contents: read`) executa a branch e sobe `*-linux.png`; **commit** (`contents: write`) checkout limpo, revalida o input (`check-ref-format`, nunca `main`), baixa o artefato em `$RUNNER_TEMP/regen`, copia só PNG regulares (`^[a-z0-9-]+-linux\.png$` + assinatura de 8 bytes) para `e2e/harness-visual.spec.ts-snapshots/`, `core.hooksPath=/dev/null`, `commit --no-verify` — nenhum código da branch roda nesse job. O push é o último passo. Um push com o `GITHUB_TOKEN` **não** dispara o CI — depois do regen, rode **CI** via `workflow_dispatch` na mesma branch. O **bot completo** fica no **U-F4-6**.

---

## PRs mergeados (horários BRT)

Trilha Material 3 / harness até este checkpoint. Spike U-F0-2 não teve PR.

| Item                           | PR                                                                                                | Merge (BRT)         |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------- |
| U-F0-1 ADR Material 3          | [#74](https://github.com/JordyNicholas/Intro/pull/74)                                             | 16/10/2026 16:57    |
| U-F0-1b ressalvas              | [#79](https://github.com/JordyNicholas/Intro/pull/79)                                             | 16/10/2026 18:19    |
| U-F0-2 spike de biblioteca     | commit [`5670c92`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/RELATORIO.md) | 16/10/2026 (sem PR) |
| U-F2-1 gerador de tokens       | [#81](https://github.com/JordyNicholas/Intro/pull/81)                                             | 19/10/2026 17:01    |
| U-F2-1b acompanhamento         | [#82](https://github.com/JordyNicholas/Intro/pull/82)                                             | 19/10/2026 17:11    |
| U-F2-1c R10 + S1–S7            | [#83](https://github.com/JordyNicholas/Intro/pull/83)                                             | 19/10/2026 17:28    |
| U-F2-1d T1–T3 e T5             | [#84](https://github.com/JordyNicholas/Intro/pull/84)                                             | 19/10/2026 17:41    |
| U-F2-1e L1–L5                  | [#85](https://github.com/JordyNicholas/Intro/pull/85)                                             | 19/10/2026 17:56    |
| U-F2-1f M1–M5                  | [#86](https://github.com/JordyNicholas/Intro/pull/86)                                             | 19/10/2026 18:07    |
| U-F0-7a infra de componente    | [#87](https://github.com/JordyNicholas/Intro/pull/87)                                             | 19/10/2026 18:25    |
| Q-F0-T fallbacks `color-mix`   | [#88](https://github.com/JordyNicholas/Intro/pull/88)                                             | 19/10/2026 18:46    |
| docs M3 tokens/regras          | [#89](https://github.com/JordyNicholas/Intro/pull/89)                                             | 19/10/2026 19:03    |
| U-F0-7b harness `/dev/harness` | [#90](https://github.com/JordyNicholas/Intro/pull/90)                                             | 19/10/2026 20:59    |
| U-F0-5 baseline visual Linux   | [#91](https://github.com/JordyNicholas/Intro/pull/91)                                             | 20/10/2026 00:11    |

O CSS gerado **não** é importado pelo app. U-F2-2 ainda não começou.

---

## Checkpoint parcial

Itens da Fase 0 **sem entrega verificada** neste checkout (sem PR que cumpra o critério de aceite, ou aceite só parcial). Não fecha a Fase 0.

| Item                                 | Estado                                                                                                                                                                                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **U-F0-3**                           | Spike de suporte CSS no webview / `window.confirm` — sem PR                                                                                                                                                                                              |
| **U-F0-4**                           | Caracterização Playwright do caminho LLM (QA) — sem PR                                                                                                                                                                                                   |
| **U-F0-6**                           | Hipóteses Rewrite / `onBlur` / Ctrl+Z / header 390px — sem PR                                                                                                                                                                                            |
| **U-F0-8 / Q-F0**                    | Findings de axe nomeados no harness ([#90](https://github.com/JordyNicholas/Intro/pull/90)); **sem** projeto WebKit no CI. Pendentes: `forced-colors`, Tab/Shift+Tab e trap do Dialog, **Menu**, axe com Dialog/Snackbar abertos, QA-AXE-002/004/005/006 |
| **U-F0-9**                           | Teste unitário do rascunho do wizard sem `apiKey` (Eng) — sem PR                                                                                                                                                                                         |
| **U-F0-10**                          | Parecer final de licença e NOTICE — pendentes no [ADR 003](./003-material-3-padrao.md)                                                                                                                                                                   |
| **U-F0-11**                          | Labels, template de PR e convenção de branches — sem PR                                                                                                                                                                                                  |
| Wordmark e tipografia dos documentos | Em aberto no ADR 003                                                                                                                                                                                                                                     |
| Pendências 1–11 do harness           | Abertas em [`visual-harness.md`](../reference/visual-harness.md#pendências-para-u-f0-5)                                                                                                                                                                  |
| **T4 = U-F2-2c**                     | `--intro-caution` + container (dono UX), com os aliases do U-F2-2. O [#84](https://github.com/JordyNicholas/Intro/pull/84) entregou T1–T3 e T5; T4 continua **pendente** ([`m3-tokens.md`](../reference/m3-tokens.md))                                   |
| **Q-F8**                             | Harness de export (dono QA) — sem PR                                                                                                                                                                                                                     |
| **F-PII-b**                          | Histórico PII; autorização em princípio; confirmação final do Jordy pendente                                                                                                                                                                             |
| **#80**                              | Draft até o F-1b — [#80](https://github.com/JordyNicholas/Intro/pull/80)                                                                                                                                                                                 |

U-F0-0 (CI / E-F-1) e PII HEAD (F-PII-a / a2) seguem na trilha Eng; não são reabertos aqui.

---

## Gates restantes para o U-F2-2

O merge deste ADR **não** libera U-F2-2.

| Gate                                                                                                                 | Dono   | Estado                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Q-F0-T** roteiro **manual** (Tauri 2 em Ubuntu 22.04 / webkit2gtk, WKWebView, WebView2; 12 linhas, claro e escuro) | **QA** | **Pendente.** [#88](https://github.com/JordyNicholas/Intro/pull/88) cobriu fallbacks `color-mix` no CSS; suporte no webkit2gtk 2.36 **não verificado**. Sem o gate, a biblioteca (caminho A) permanece **Proposto** no ADR 003.                                    |
| Células do harness em **px inteiros**                                                                                | UX     | Entregue na recomendação (c): medidas em px inteiros no CSS importado (`grid.css` / `page.css`); spec exige alturas inteiras sem correção em runtime (sem snap / calc-size)                                                                                        |
| Regeneração mínima via CI                                                                                            | UX     | Entregue na recomendação (c): `baseline-regen.yml`, só mantenedor (`workflow_dispatch`), ubuntu-24.04; jobs regen (read + artefato) e commit (write, sem código da branch); label `baseline-update` (o mantenedor cria). Push com `GITHUB_TOKEN` não dispara o CI. |

A baseline WebKit (decisão 2) **não** é gate do U-F2-2: vem **depois** dele e **antes da Fase 3**.

---

## Consequências

- 196,55 d permanece o total UX caminho A; a faixa ±25% é acompanhamento, não um novo plano.
- Chromium Linux (#91) continua a baseline até o conjunto WebKit (pós-U-F2-2).
- Bot de snapshot completo não entra agora; U-F4-6.
- Biblioteca caminho A, wordmark, tipografia de PDF/DOCX e parecer de licença **não** mudam neste ADR.
- Processo de atualização das PNGs: [`visual-harness.md`](../reference/visual-harness.md#estratégia-de-baseline) e [`CONTRIBUTING.md`](../../CONTRIBUTING.md). Dois workflows (e2e compara; baseline-regen escreve só `*-linux.png` numa branch ≠ `main`).
- **T4 = U-F2-2c** (caution + container) permanece pendente até o U-F2-2.

---

## Seguimento — fidelidade do harness

Não altera as três recomendações aceitas. Depois do #93 (merge `4b1a249`):

1. **Isolamento de CSS.** Chrome do harness só em classes `harness-page__*` / `harness-cell__*` / `harness-section__*`. `.harness-page p` (e `h1` / `fieldset` / `legend`) vazava `margin: 0` e `letter-spacing: 0` para os `<p>` dos componentes (especificidade 0,1,1 contra utilitários Uno 0,1,0). A `letter-spacing: 1px` da caption no `grid.css` era regra morta sob esse vazamento e foi removida. Allowlist: o sujeito do seletor precisa de `.harness-*`; falha `.paper-sheet p`, `[data-harness-theme] p`, `[data-harness-cell] p`, `*`, `div p`, `[data-harness-state|component]`, e o mesmo dentro de `@layer` / `@container`. Alturas viram `harness-cell--h-*`. Hover/foco/diálogo usam classes pin no nó do produto.
2. **`maxDiffPixels: 64`** junto do `maxDiffPixelRatio: 0.002`. Playwright 1.63 combina com `Math.min` dos dois orçamentos; nas células do harness o teto efetivo é 64. Sem o absoluto, o ratio numa célula larga (sample-cv-dialog) engole um `+2px` de margin num `<p>` do produto.
3. **Caso negativo largo:** um único `<p>` (`p.text-xs`) em `sample-cv-dialog--default--light`; o spec exige um diff entre 100 e 1778 px.
4. **Fonte do produto no body da célula.** `.harness-cell__body` copia `line-height: 1.55` e `letter-spacing: 0.005em` de `body` em `app.css`, para o `line-height: 20px` do `.harness-page` não herdar para o interior.
