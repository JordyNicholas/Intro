# Adotar Material 3 padrão como sistema de design do Intro

**Status:** duas decisões, dois estados — ver tabela abaixo.  
**Data:** 2026-10-16  
**Item:** U-F0-1 (plano vigente de migração Intro → Material 3, §0.1–0.2; totais de esforço: v3.8)  
**Companions:** [`../reference/branding.md`](../reference/branding.md) · [`../design/STACK.md`](../design/STACK.md) · spike [U-F0-2 @ `5670c92`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/RELATORIO.md) · [ADR 004 — checkpoint U-F0-12](./004-checkpoint-fase-0.md)

O ADR #74 e este follow-up (U-F0-1b) são só documentação. Nada em `src/`, testes, CI ou dependências.

| Decisão                                                                                                                                                                                                      | Neste ADR (docs)                                 | No merge deste ADR                                           | Depois do gate Tauri/WebKit                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| **Visual M3** (cantos arredondados, containers tonais, elevação, error container, cards e FAB quando fizerem sentido) + **tipografia da UI** (Roboto Flex, sem serifa) + **semente** (acento atual)          | Proposto                                         | **Aceito** (ratificação do Jordy)                            | Aceito                                                                          |
| **Biblioteca (caminho A):** Bits UI + componentes próprios + tokens `@material/material-color-utilities`. Jordy, 16/10/2026 ~16:51 BRT: manter A, aceitando ≈ 8,2 d a mais, para evitar problemas de licença | **Proposto — condicionado ao gate Tauri/WebKit** | permanece **Proposto** (o merge **não** aceita a biblioteca) | **Aceito** se o gate passar; senão o ADR registra “não verificado” num PR curto |

---

## Contexto

Intro vai ser **open source** (repositório [JordyNicholas/Intro](https://github.com/JordyNicholas/Intro); `LICENSE` MIT — ver [Verificações neste checkout](#verificações-neste-checkout)). A identidade visual v1 — ink-on-vellum, cantos de 2px, poucos cards, serifa Newsreader na marca e na UI — diferencia o produto, mas também aumenta a barreira para quem contribui e para quem avalia o projeto.

Elementos visuais comuns e a tendência do Material 3 reduzem essa barreira: um contribuidor reconhece botões, containers, elevação e a escala tipográfica sem aprender um kit editorial próprio.

O próprio [`STACK.md`](../design/STACK.md) exige ADR para mudar stack. Esta decisão cobre o **sistema de design** (visual, tipografia da UI, semente de cor) e registra o resultado do spike de biblioteca (U-F0-2). A migração de código **não** está feita.

---

## Decisão

Decisão do Jordy em **16/10/2026** (plano vigente §0.1): adotar o **visual padrão do Material 3** e a **tipografia M3 padrão, sem serifa**.

Fica decidido (visual — **Aceito no merge**):

- **Visual M3 padrão:** cantos arredondados (shape scale M3), containers tonais, elevação, error container, cards e FAB **quando fizerem sentido**.
- **Tipografia da UI:** escala M3, sem serifa — **Roboto Flex** (plano: `@fontsource-variable/roboto-flex`, OFL-1.1; self-host; implementação em U-F2-3, não neste ADR).
- **Semente de cor:** o acento atual. [`branding.md`](../reference/branding.md) cita `#1e4d6b` no tema claro (“e.g.”). **Verificado** em [`src/app.css`](https://github.com/JordyNicholas/Intro/blob/main/src/app.css) (`:root` e `.paper-sheet`: `--accent: #1e4d6b`; tema escuro: `#7eb0cc`). O `primary` do esquema gerado **não** é igual ao hex da semente (esperado). Isso evita o roxo-padrão do M3 (`#6750A4`) e preserva a hard rule 1 (sem visual “roxo/IA”).
- **Hard rules 1, 2, 3 e 5** de `branding.md` **permanecem**.

**Biblioteca (caminho A) — Proposto até o gate Tauri:** Bits UI + componentes próprios M3 + tokens `@material/material-color-utilities`. Ver [Resultado do spike U-F0-2](#resultado-do-spike-u-f0-2).

**Decisão do Jordy em 16/10/2026 ~16:51 BRT:** manter o **Caminho A**, aceitando ≈ **8,2 d** a mais em relação ao B', por querer **evitar problemas de licença**. O critério 4 (licença) **segue com parecer final dele pendente**. O merge do ADR **não** promove a biblioteca a Aceito: o status permanece **Proposto** até o gate Tauri/WebKit passar.

O **gate Tauri (Q-F0-T)** (**dono: QA**) — roteiro manual de 12 linhas em Ubuntu 22.04 / WKWebView / WebView2, claro e escuro, mais auditoria estática de CSS para Safari 16 — é **condição técnica de verificação**, não uma decisão do Jordy. O merge do ADR **não dispensa** os testes obrigatórios: gate Tauri, Menu, Tab/Shift+Tab, trap do Dialog, leitor de tela, tema escuro, `forced-colors`, `reduced-motion`.

**Ainda em aberto** (não inventar decisão):

| Item                                               | Nota                                                                                                                                                 |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Wordmark “Intro”** e tile do favicon             | Segue serifado como arte (SVG) ou passa para Roboto Flex? Pergunta 4 do plano §7.2.                                                                  |
| **Tipografia dos documentos** (CV/carta, PDF/DOCX) | Continuam com a tipografia dos modelos, independente da UI? Pergunta 5 do plano §7.2.                                                                |
| **Parecer de licença**                             | Critério 4 do spike: textos lidos; parecer **final** do Jordy **pendente** (a escolha do A para evitar problemas de licença não fecha esse parecer). |

---

## Alternativas consideradas

| Opção                                           | O quê                                                                                                                                | Destino                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A — M3 como sistema, identidade v1**          | Tokens/papéis M3 **mantendo** a marca editorial: raio 2px, cards só com interação, serifa Newsreader na UI, error container proibido | **Rejeitada** pelo Jordy em 16/10/2026                                                                                                                                                                                                                                                                                                    |
| **B — Material 3 padrão** (esta decisão)        | Visual e tipografia M3 padrão; semente = acento atual                                                                                | Visual: **Aceito no merge**. Biblioteca: ver caminho A abaixo                                                                                                                                                                                                                                                                             |
| Manter o kit v1 sem M3                          | Continuar ink-on-vellum / Newsreader como stack travado                                                                              | Superada pela decisão B                                                                                                                                                                                                                                                                                                                   |
| SMUI / `@material/web` como base de componentes | SMUI é M2; `@material/web` em modo manutenção                                                                                        | Descartadas no plano §2.1 (antes do spike); não reabertas aqui                                                                                                                                                                                                                                                                            |
| **B' — `m3-svelte`**                            | Biblioteca pronta M3                                                                                                                 | Não vence a regra de §2.1 (falha estrutural no critério 5). Jordy (16/10/2026 ~16:51 BRT) manteve o A para evitar problemas de licença; critério 4 ainda pendente de parecer final                                                                                                                                                        |
| **Híbrido**                                     | Visual `m3-svelte` vendorado + Bits/próprio onde o a11y faltar                                                                       | **Descartado.** Estimativa ≈ 15–18 d **[E]** = interpolação entre 13,8 e 22,0, **sem decomposição** item a item. Custa **4–7 d a menos** que o A (não “custo próximo do A”). Motivo do descarte: plugin `vite-plugin-functions-mixins` (peer Vite 7), um mantenedor, e Tabs/Snackbar do `m3-svelte` já falham o contrato de a11y do Intro |

---

## Consequências

- `docs/reference/branding.md` fica **em revisão** (link para este ADR). As regras **não** foram reescritas neste ADR; a reescrita das regras visuais vem depois da ratificação no merge.
- `docs/design/STACK.md` registra o ADR; **não** declara a migração feita. As linhas _UI styling_ e _Fonts_ ainda descrevem o que está na `main`.
- Testes de contrato que fixam o visual v1 serão **reescritos no PR de U-F2-2**, não aqui. Hoje (verificado em `main`):
  - [`src/lib/ux/task-screens.test.ts`](https://github.com/JordyNicholas/Intro/blob/main/src/lib/ux/task-screens.test.ts) — `not.toContain('rounded')`
  - [`src/lib/ux/desk-chrome.test.ts`](https://github.com/JordyNicholas/Intro/blob/main/src/lib/ux/desk-chrome.test.ts) — `border-radius: 0`
  - [`src/lib/ux/shared-controls.test.ts`](https://github.com/JordyNicholas/Intro/blob/main/src/lib/ux/shared-controls.test.ts) — hex dos tokens e `min-height:48px` (alvo 48px **permanece** como contrato novo)
- Código, tokens, fonte e `uno.config.ts` (`borderRadius.md = 2px`, verificado) mudam em PRs posteriores (U-F2-*). `ux-conventions.md` não foi relido para este ADR além do que já consta no plano **[N no plano]**; notices → snackbar etc. ficam para esses PRs.
- **Tamanho do trabalho** — totais do plano **v3.8**, estimativas **[E] sem execução empírica**: o total **290,7–323,85** dias úteis é do **caminho A** (UX Caminho A **196,55 d**); **B' ≈ 283–316** d (UX B' **188,35 d**). A diferença A × B' nas linhas U-F2-4…18 (**22,0 × ≈ 13,8 d**, Δ **≈ 8,2 d**) vem do **relatório do spike** @ `5670c92`, não de uma soma refeita das linhas atuais da Fase 2 (essa soma é **23,0 d**). Portanto os **8,2 d são estimativa aproximada**. Risco R3 (perda de diferenciação visual) **aceito** pelo Jordy em favor do open source.

### Custo U-F2-4…18 **[E]** (estimativa; sem base empírica deste spike)

Fonte: relatório do spike @ [`5670c92`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/RELATORIO.md) (seção “Custo em dias”), que cita o plano (U-F2-4…18). Nada desses itens foi implementado no app. Rotulado **[E]**.

| Caminho                                                 | Dias **[E]** | O que inclui                                                                                                                                                                                                                                                       |
| ------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A** (8–12 componentes próprios + Bits em Dialog/Tabs) | **22,0**     | U-F2-4…18: Button/IconButton/seleção, TextField, Chips, Dialog, Tabs, Progress, Snackbar, Stepper/Alert, Picker, Nav, Card/FAB/**Menu**/tabela, …                                                                                                                  |
| **B'** (`m3-svelte` + próprios que o plano já exige)    | **≈ 13,8**   | integração ≈ 2 d + Stepper/Alert/Picker/tabela/Snackbar próprios                                                                                                                                                                                                   |
| **Diferença A − B'**                                    | **≈ 8,2**    | Do relatório do spike (22,0 − 13,8). **Estimativa aproximada:** a soma das linhas atuais da Fase 2 é **23,0 d**, não 22,0.                                                                                                                                         |
| **Híbrido descartado**                                  | **≈ 15–18**  | **Interpolação** entre 13,8 e 22,0, **sem decomposição** item a item (o spike cita Tabs U-F2-8 = 1,0 + envelopar Dialog/ARIA + pin do plugin, sem partir os demais dias). **4–7 d a menos** que o A. Descartado por risco de dependência e a11y, **não** por custo |

Proibições hoje cobertas por teste (sem `prefers-color-scheme` no CSS, sem `backdrop-blur`, gradientes só na landing): o plano §0.2 **propõe manter as três** `[I]`. Não é decisão do Jordy; fica como proposta até U-F2-2.

---

## Regras de `branding.md`: revogadas, mantidas, em aberto

Fonte: [`docs/reference/branding.md`](https://github.com/JordyNicholas/Intro/blob/main/docs/reference/branding.md) na `main`. O plano vigente §0.2 (e o recorte histórico em [`67af644`](https://github.com/JordyNicholas/Intro/blob/67af644/docs/reference/branding.md)) usam o mesmo arquivo como fonte das regras. Ver [Verificações neste checkout](#verificações-neste-checkout) para o `git diff`.

Destinos da coluna da direita = plano §0.2, conferidos contra o arquivo real. Linhas presentes no arquivo e **ausentes** do §0.2 (Ink, Mark) entram na tabela **sem inventar destino**.

| Regra atual (seção do `branding.md`)                                                                                               | Destino na v2 (após ratificação do visual)                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status** “Locked for v1 identity”                                                                                                | Reabrir. Neste ADR: **em revisão**, com link para este ADR. Depois do merge (visual Aceito): identidade v2 Material 3                                                                       |
| _Visual kit_ · **Metaphor** “Document desk — ink, paper, first line of a letter”                                                   | Vira narrativa de produto, não regra visual                                                                                                                                                 |
| · **Canvas** “Warm paper / vellum (`--canvas`)… not flat white”                                                                    | Superfícies tonais geradas da semente (`surface`, `surface-container*`)                                                                                                                     |
| · **Ink (primary text)** “Deep slate / near-black (`--ink`)”                                                                       | **Não listada como linha própria no §0.2.** O mapa de tokens do plano §2.2 aponta `--ink` → `on-surface` (valores do gerador)                                                               |
| · **Accent** “steel-blue (`--accent`, e.g. `#1e4d6b` light)”                                                                       | Vira a **semente** do esquema M3 (`primary` é derivado, não igual ao hex)                                                                                                                   |
| · **Dark mode** “System / Light / Dark… `.paper-sheet` stays light”                                                                | **Mantida** (toggle e `paper-sheet` clara); os valores passam a vir do gerador                                                                                                              |
| · **Secondary** “hairline borders… not card grids”                                                                                 | `outline-variant` + containers tonais; cards permitidos                                                                                                                                     |
| · **Type — brand** “display serif (e.g. Newsreader)”                                                                               | **Revertida na UI:** Roboto Flex + escala M3. **Wordmark: em aberto** (ver abaixo)                                                                                                          |
| · **Type — UI** “Same serif family… Avoid Inter / Roboto / Arial”                                                                  | **Revertida:** Roboto Flex, escala tipográfica M3                                                                                                                                           |
| · **Mark** “Static opening line / doorway glyph + wordmark lockup”                                                                 | **Não listada no §0.2** além do wordmark. Glifo/lockup: **em aberto** (não decidido neste ADR)                                                                                              |
| · **Atmosphere** “paper grain / ink wash”                                                                                          | Remover (opcional só na landing)                                                                                                                                                            |
| · **Motion** “Working screens stay still… opacity only”                                                                            | Manter `prefers-reduced-motion` e durações curtas; liberar transições padrão do M3 (container, estado)                                                                                      |
| · **Controls** “primary = solid rectangle (sharp corners); secondary = underline”                                                  | Conjunto de botões M3 (filled, tonal, outlined, text, elevated) e shape scale M3                                                                                                            |
| · **Errors** “Never solid filled danger bars”                                                                                      | **Revertida:** error container permitido (`error-container` / `on-error-container`)                                                                                                         |
| _Hard rule_ **#4** “Cards sparingly — only with an interaction”                                                                    | Cards (selecionáveis, de lista) e FAB onde fizerem sentido                                                                                                                                  |
| _Hard rules_ **#1** (sem gradiente roxo/IA), **#2** (sem teal do Flux), **#3** (landing brand-first), **#5** (um sistema de marca) | **Mantidas**                                                                                                                                                                                |
| _Token sketch_ (`--canvas`, `--ink`, `--accent`, `--rule`, `--danger`…)                                                            | Mapa para `--md-sys-*` (plano §2.2), aliases na transição                                                                                                                                   |
| _Logotype_ · **Wordmark** “Display serif, tracking tight”                                                                          | **Em aberto** — pergunta 4 do §7.2                                                                                                                                                          |
| _Logotype_ · **Tile** do favicon                                                                                                   | **Em aberto** (mesma pergunta 4)                                                                                                                                                            |
| _Shell_ · “Mobile: floating/island nav”; tap ≥ 44px                                                                                | Navigation Bar (compact) e Rail (medium+). `branding.md` diz ≥ **44px**; os testes de contrato exigem **48px** (verificado em `shared-controls.test.ts`). Plano §0.2: alvo **48px mantido** |

---

## Resultado do spike U-F0-2

**Relatório:** [`spike/u-f0-2/RELATORIO.md`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/RELATORIO.md) na branch `ux/spike-u-f0-2-bitsui-vs-m3svelte`, commit [`5670c92`](https://github.com/JordyNicholas/Intro/commit/5670c92) (16/10/2026; corrige o `2ca8889`). Sem PR. Diretório isolado; `src/` do Intro não foi alterado.

Evidência no mesmo commit: [`evidence/licenses/`](https://github.com/JordyNicholas/Intro/tree/5670c92/spike/u-f0-2/evidence/licenses), [`evidence/github.json`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/github.json), [`evidence/css-features.json`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/css-features.json), [`evidence/vendoring.json`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/vendoring.json), [`path-a-vite-dev.log`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/path-a-vite-dev.log) / [`path-b-vite-dev.log`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/path-b-vite-dev.log).

**Recomendação (caminho A), alinhada ao relatório @ `5670c92`:**

> Caminho A escolhido (Jordy, 16/10/2026 ~16:51 BRT: manter A, aceitando ≈ 8,2 d a mais, para evitar problemas de licença; critério 4 com parecer final ainda pendente). Motivo técnico do spike: as Tabs do `m3-svelte` não seguem o padrão APG (falha estrutural de teclado/ARIA, critério 5) e o piso de CSS do webkit2gtk não foi verificado para nenhuma opção (critério 3, pendente de teste manual). O B' passa no critério 1 (com pin no `overrides`; aviso de peer no Bun), no 2 e no 7. Os critérios 3, 4 (parecer final do Jordy) e 9 (orçamento U-F2-15) ficam pendentes. Custo do A: 8–12 componentes próprios ≈ 22,0 d **[E]** (U-F2-4…18 do spike; soma atual da Fase 2 = 23,0 d — os 8,2 d são aproximados). Híbrido descartado: ≈ 15–18 d **[E]** (interpolação; ver tabela de custo). Status da biblioteca: **Proposto** até o gate Tauri.

Não se adiciona `m3-svelte` nem `vite-plugin-functions-mixins` ao app. O repositório da lib pode servir de referência visual (Apache-2.0). Stepper, Alert/Banner e o Snackbar com as regras de a11y do Intro são próprios em qualquer caminho (plano §2.1). **Menu está no escopo do A** (U-F2-18) — teste obrigatório, não condicional.

### Placar (passa / falha / pendente / não verificado)

Graus do relatório @ `5670c92`. Critérios 1–9 = plano vigente §2.1.

| #   | Critério                                                             | A. Bits UI + próprio                                                                                                                                                                                                                                                                                                                                                           | B'. m3-svelte                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Vite 8: `bun install` limpo + `vite build` (ou pin sustentável)      | **Passa.** Bun e npm exit 0; Vite 8.3.4; bits-ui 2.19.5                                                                                                                                                                                                                                                                                                                        | **Passa** pelo método do plano: Bun install exit 0 (aviso de peer `vite@^7.2.4`); `vite build` exit 0; `overrides` npm resolve o ERESOLVE. npm **sem** pin dá ERESOLVE — **risco** (o repo tem `package-lock.json` e `bun.lock`), **não** falha do critério                                                                                                                                                                              |
| 2   | SSR / SvelteKit                                                      | **Passa**                                                                                                                                                                                                                                                                                                                                                                      | **Passa**                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 3   | WebKit: Playwright **e** webkit2gtk mais antigo, WebView2, WKWebView | **Pendente** no piso. Playwright WebKit **27.2**: 8/8 (`evidence/e2e-path-a.log`). Esse motor está **muito acima** do piso Tauri (~webkit2gtk 2.36 ≈ Safari 16)                                                                                                                                                                                                                | **Pendente** no piso. Playwright: **7/8** — única falha Tabs (`evidence/e2e-path-b.log`). CSS no bundle (`css-features.json`): B' `linear(` 8, `oklch(from` 23, `calc(infinity` 1; A = 0. Pacote `m3-svelte@7.2.1`: `linear(` 11, `oklch(from` 1, `calc(infinity` 1, `light-dark(` 380, `@starting-style` 2, `anchor-name` 12                                                                                                            |
| 4   | Licença + parecer do Jordy                                           | **Pendente.** Textos lidos ([`evidence/licenses/`](https://github.com/JordyNicholas/Intro/tree/5670c92/spike/u-f0-2/evidence/licenses)): bits-ui MIT; MCU Apache-2.0. Parecer do Jordy **não existe**; NOTICE definitivo não escrito                                                                                                                                           | **Pendente.** Textos: `Apache-2.0 OR GPL-3.0-only` (escolha Apache, compatível com o MIT do Intro **se** o Jordy concordar). GitHub API: `NOASSERTION` ([`github.json`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/github.json))                                                                                                                                                                          |
| 5   | a11y (axe + teclado no roteiro)                                      | **Passa** no que o harness rodou: 8/8 WebKit, axe 0 serious/critical (Dialog fechado). Cobertura incompleta — testes obrigatórios abaixo                                                                                                                                                                                                                                       | **Falha** estrutural: Tabs **sem** `role="tab"` / `tablist` / `aria-selected`. Placar honesto: **7/8**. A falha antiga de TextField era artefato do Playwright; em `5670c92` o teste clica no `<input>` e passa. axe 0 violações. Snackbar B': sem `role="status"`/`aria-live` ([`snackbar-aria-path-b.json`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/snackbar-aria-path-b.json); o teste só registra) |
| 6   | Tokens e fonte                                                       | **Passa.** Semente `#1e4d6b` → `--md-sys-*`; Roboto Flex OFL-1.1. Spike: `primary` claro `#276389`, escuro `#96cdf8`, `surface` `#f7f9ff` / `#101417`                                                                                                                                                                                                                          | **Passa.** Alias `--m3c-*` + snippet `--m3-density`; Roboto Flex no lugar de Google Sans Flex                                                                                                                                                                                                                                                                                                                                            |
| 7   | UnoCSS                                                               | **Passa**                                                                                                                                                                                                                                                                                                                                                                      | **Passa** (preset oficial + atalho `state-layer`)                                                                                                                                                                                                                                                                                                                                                                                        |
| 8   | Vendoring / sustentação                                              | **Passa** como via sustentável (MIT). Vendorar os 977 arquivos de `dist/` do Bits UI **não** é o caminho prático ([`vendoring.json`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/vendoring.json); [`github.json`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/github.json): bits-ui 3612★ / huntabyte 977 commits) | **Passa** vendorar os `.svelte` (54 arquivos); depende de `vite-plugin-functions-mixins` (peer Vite 7). Um mantenedor (KTibow 819 commits; 464★)                                                                                                                                                                                                                                                                                         |
| 9   | Bundle ≤ orçamento U-F2-15                                           | **Pendente** — U-F2-15 ainda não tem teto. Medido no harness: JS+CSS gzip **54 079 B**                                                                                                                                                                                                                                                                                         | **Pendente**. Medido: **47 596 B** gzip. Leve vantagem B' no harness; o bundle do A é **piso** (ver viés)                                                                                                                                                                                                                                                                                                                                |

Regra de §2.1: _m3-svelte vence se 1–4 passarem **e** o axe (5) não tiver falha estrutural._ O 1 do B' **passa** (tem saída: Bun + pin). O 4 está **pendente** nos dois (parecer). O 5 do B' **falha** (Tabs). O 3 está pendente nos dois. **Caminho A.** O critério 1 **não** é o motivo.

### Viés do harness (registrar)

No caminho A **só Dialog e Tabs vêm do Bits UI**. Button, TextField e Snackbar foram **escritos à mão** no spike. O B' usou os componentes da lib como vêm.

Consequências:

- O A foi afinado (contraste da aba 3,57:1 corrigido). O B' não teve ajuste equivalente.
- Em `5670c92` o teste de Tabs exige só `[role="tab"]` (sem `.or(testid)`). A falha do B' nas Tabs **não** depende mais de testid.
- O **bundle do A é piso**, não empate: os widgets próprios do harness são mínimos. O A final (U-F2-4…18) terá mais JS/CSS do que os 54 kB medidos.
- O teste de Dialog chamado “focus trap” só verifica abrir, Esc e retorno do foco — **não** Tab/Shift+Tab.

Nenhum desses vieses inverte a recomendação A (a falha APG das Tabs do B' é real).

### Pendentes (não avaliados)

| Pendência                                              | Por quê                                                                                                              | Para onde                                                |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| **Piso webkit2gtk / Tauri**                            | Playwright WebKit 27.2 ≠ Ubuntu 22.04 webkit2gtk 2.36 ≈ Safari 16; WebView2 e WKWebView **não** rodaram              | **Q-F0-T** (condição técnica); U-F0-8 / Q-F0             |
| **Parecer do Jordy sobre licença**                     | Plano §2.1 exige parecer; o spike só leu os LICENSE                                                                  | Jordy; U-F0-10 (NOTICE)                                  |
| **Orçamento de bundle U-F2-15**                        | Item ainda sem teto; os números do spike são informativos                                                            | U-F2-15                                                  |
| Tema escuro, `forced-colors`, `prefers-reduced-motion` | Harness só no tema claro; sem essas media queries                                                                    | Testes **obrigatórios** em U-F0-8 / Q-F0                 |
| Tab / Shift+Tab e trap do Dialog                       | Não exercitados (só Esc + retorno de foco)                                                                           | Testes **obrigatórios** em U-F0-8 / Q-F0                 |
| **Menu**                                               | Fora do roteiro dos 5 blocos; **está no escopo do A** (U-F2-18, Card/FAB/Menu)                                       | Teste **obrigatório** em U-F0-8 / Q-F0 (não condicional) |
| axe com Dialog/Snackbar visíveis                       | axe rodou com Dialog fechado e sem Snackbar                                                                          | Testes **obrigatórios** em U-F0-8 / Q-F0                 |
| Leitor de tela                                         | Não coberto (declarado no spike)                                                                                     | QA / RC                                                  |
| `vite dev` no isolado (Vite 8.3.4 + Rolldown)          | Logs em `evidence/path-*-vite-dev.log`: o mesmo erro nos dois (`Could not resolve 'node:module'`). Não discriminante | Fora deste ADR                                           |

---

## Critério de revisão

**Merge deste ADR (docs only):**

1. Jordy confirma a decisão visual B (Material 3 padrão, Roboto Flex na UI, semente = acento atual). **No merge, só essa fatia passa a Aceito.**
2. Jordy já escolheu o **Caminho A** (16/10/2026 ~16:51 BRT, aceitando ≈ 8,2 d a mais para evitar problemas de licença). O status da biblioteca permanece **Proposto** até o gate Tauri (Q-F0-T) — condição técnica, não decisão de produto. O merge do ADR **não** promove a biblioteca a Aceito nem dispensa os testes obrigatórios.
3. A tabela de regras bate com `docs/reference/branding.md` (fonte). Hard rules 1, 2, 3 e 5 seguem mantidas.
4. Wordmark e tipografia de PDF/DOCX continuam **em aberto**.
5. O resumo do spike **não** trata o critério 1 do B' como falha.
6. Critério 4 (licença) permanece **pendente** nos dois caminhos até o **parecer final** do Jordy.

**Gate Tauri (Q-F0-T)** (**dono: QA**) — **condição técnica de verificação**, não uma decisão do Jordy. O merge do ADR **não dispensa** estes testes obrigatórios: gate Tauri, Menu, Tab/Shift+Tab, trap do Dialog, leitor de tela, tema escuro, `forced-colors`, `reduced-motion`. Sem o gate, o caminho A permanece **Proposto** e o piso WebKit/Tauri permanece não verificado. Antes de congelar tokens / U-F2-2; estimativa QA ≈ **0,5–1,0 d [E]**. Resultado entra num PR curto de atualização deste ADR (“verificado em …” ou “não verificado”).

1. Empacotar o harness do **caminho A** em **Tauri 2** no **Ubuntu 22.04 (webkit2gtk 2.36)**, no **macOS mais antigo suportado (WKWebView)** e no **Windows (WebView2)**.
2. Roteiro de **12 linhas**, temas **claro e escuro:** renderização dos tokens; Dialog abre, Esc fecha, Tab/Shift+Tab preso, foco volta; Tabs com setas, Home e End; TextField (clique no label e no campo); Snackbar (texto e fechamento); Menu; `prefers-reduced-motion` e `forced-colors` (onde o SO permite); screenshot de cada tela.
3. Em paralelo, **auditoria estática de CSS** do bundle (alvo **Safari 16.0**: stylelint `no-unsupported-browser-features` ou `caniuse`) e `grep` das funções, com comando e resultado em evidência (o spike já tem [`css-features.json`](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/evidence/css-features.json) do harness, não do webview Tauri). `color-mix()` é Safari ≥ 16.2 (ausente em 16.0 e 16.1); suporte no webkit2gtk 2.36 não verificado.
4. Cobertura que o spike não testou — tema escuro, `forced-colors`, `reduced-motion`, Tab/Shift+Tab e trap do Dialog, **Menu** (obrigatório), axe com Dialog/Snackbar abertos — entra como **testes obrigatórios** em **U-F0-8 / Q-F0**.

---

## Verificações neste checkout

Conferidas em 16/10/2026 (e reconfirmadas na `main` vigente ao abrir U-F0-1b). Sem pin de SHA de base.

| Item                                                                          | Resultado                                                                                                                                                                      |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **`LICENSE` do projeto**                                                      | Primeira linha: `MIT License`. Copyright: `(c) 2026 JordyNicholas`.                                                                                                            |
| **`--accent` em `src/app.css`**                                               | `:root`: `#1e4d6b`. `.paper-sheet`: `#1e4d6b`. `data-theme='dark'`: `#7eb0cc`.                                                                                                 |
| **`git diff 67af644 HEAD` nos arquivos citados**                              | **Não está vazio** (este ADR + banner de `branding.md` + seção de `STACK.md` + `LICENSE` #71). Ver abaixo.                                                                     |
| **`git diff 67af644 origin/main` nos arquivos de código/docs pré-existentes** | `LICENSE` mudou no #71 (`Jordy Nicholas` → `JordyNicholas`). `src/app.css`, `uno.config.ts` e os três testes de contrato citados: **vazios** na `main` vigente (reconfirmado). |

Detalhe `git diff --stat 67af644` → `main` vigente (histórico do #74 + `LICENSE` #71):

| Arquivo                                                    | O que mudou                                                                            |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `LICENSE`                                                  | Copyright: `Jordy Nicholas` → `JordyNicholas` (#71), já na `main`                      |
| `docs/reference/branding.md`                               | Só o banner **em revisão** + link para este ADR. Regras visuais **iguais** a `67af644` |
| `docs/design/STACK.md`                                     | Seção “UI layer (proposta)” + menção ao ADR 003                                        |
| `docs/decisions/003-material-3-padrao.md`                  | Introduzido no #74 (`9a7a03d`); este follow-up só anota ressalvas do QA                |
| `src/app.css`, `uno.config.ts`, testes de contrato citados | **Vazio**                                                                              |

Spike `5670c92` (existência dos arquivos de evidência): **confirmado** via `git ls-tree` / `git show` neste ambiente. Conteúdo de `css-features.json` e `github.json` lido; não reexecutei o harness.
