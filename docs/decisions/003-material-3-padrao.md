# Adotar Material 3 padrão como sistema de design do Intro

**Status:** Proposto  
**Data:** 2026-10-16  
**Item:** U-F0-1 (plano de migração Intro → Material 3 v3.6, §0.1–0.2)  
**Companions:** [`../reference/branding.md`](../reference/branding.md) · [`../design/STACK.md`](../design/STACK.md) · spike [U-F0-2](https://github.com/JordyNicholas/Intro/blob/ux/spike-u-f0-2-bitsui-vs-m3svelte/spike/u-f0-2/RELATORIO.md)

A ratificação é do Jordy no merge deste ADR. Até lá o status permanece **Proposto**; nada em `src/`, testes, CI ou dependências muda neste PR.

---

## Contexto

Intro vai ser **open source** (repositório [JordyNicholas/Intro](https://github.com/JordyNicholas/Intro); `LICENSE` MIT, conferido neste checkout). A identidade visual v1 — ink-on-vellum, cantos de 2px, poucos cards, serifa Newsreader na marca e na UI — diferencia o produto, mas também aumenta a barreira para quem contribui e para quem avalia o projeto.

Elementos visuais comuns e a tendência do Material 3 reduzem essa barreira: um contribuidor reconhece botões, containers, elevação e a escala tipográfica sem aprender um kit editorial próprio.

O próprio [`STACK.md`](../design/STACK.md) exige ADR para mudar stack. Esta decisão cobre o **sistema de design** (visual, tipografia da UI, semente de cor) e registra o resultado do spike de biblioteca (U-F0-2). A migração de código **não** está feita.

---

## Decisão

Decisão do Jordy em **16/10/2026** (plano v3.6 §0.1): adotar o **visual padrão do Material 3** e a **tipografia M3 padrão, sem serifa**.

Fica decidido:

- **Visual M3 padrão:** cantos arredondados (shape scale M3), containers tonais, elevação, error container, cards e FAB **quando fizerem sentido**.
- **Tipografia da UI:** escala M3, sem serifa — **Roboto Flex** (plano: `@fontsource-variable/roboto-flex`, OFL-1.1; self-host; implementação em U-F2-3, não neste PR).
- **Semente de cor:** o acento atual. [`branding.md`](../reference/branding.md) cita `#1e4d6b` no tema claro (“e.g.”); **verificado** em [`src/app.css`](https://github.com/JordyNicholas/Intro/blob/45da3db/src/app.css) (`--accent: #1e4d6b` no `:root`). O `primary` do esquema gerado **não** é igual ao hex da semente (esperado). Isso evita o roxo-padrão do M3 (`#6750A4`) e preserva a hard rule 1 (sem visual “roxo/IA”).
- **Hard rules 1, 2, 3 e 5** de `branding.md` **permanecem**.
- **Camada de UI (biblioteca):** caminho **A** — Bits UI + componentes próprios + tokens `@material/material-color-utilities`. Ver [Resultado do spike U-F0-2](#resultado-do-spike-u-f0-2).

**Ainda em aberto** (não decididos pelo Jordy; este ADR **não** inventa):

| Item | Nota |
| ---- | ---- |
| **Wordmark “Intro”** e tile do favicon | Segue serifado como arte (SVG) ou passa para Roboto Flex? Pergunta 4 do plano §7.2. |
| **Tipografia dos documentos** (CV/carta, PDF/DOCX) | Continuam com a tipografia dos modelos, independente da UI? Pergunta 5 do plano §7.2. |

---

## Alternativas consideradas

| Opção | O quê | Destino |
| ----- | ----- | ------- |
| **A — M3 como sistema, identidade v1** | Tokens/papéis M3 **mantendo** a marca editorial: raio 2px, cards só com interação, serifa Newsreader na UI, error container proibido | **Rejeitada** pelo Jordy em 16/10/2026 |
| **B — Material 3 padrão** (esta decisão) | Visual e tipografia M3 padrão; semente = acento atual | **Adotada** (Proposto até o merge) |
| Manter o kit v1 sem M3 | Continuar ink-on-vellum / Newsreader como stack travado | Superada pela decisão B |
| SMUI / `@material/web` como base de componentes | SMUI é M2; `@material/web` em modo manutenção | Descartadas no plano §2.1 (antes do spike); não reabertas aqui |

---

## Consequências

- `docs/reference/branding.md` fica **em revisão** (link para este ADR). As regras **não** foram reescritas neste PR; a reescrita vem depois da ratificação.
- `docs/design/STACK.md` registra o ADR; **não** declara a migração feita. As linhas *UI styling* e *Fonts* ainda descrevem o que está na `main`.
- Testes de contrato que fixam o visual v1 serão **reescritos no PR de U-F2-2**, não aqui. Hoje (verificado neste checkout):
  - [`src/lib/ux/task-screens.test.ts`](https://github.com/JordyNicholas/Intro/blob/45da3db/src/lib/ux/task-screens.test.ts) — `not.toContain('rounded')`
  - [`src/lib/ux/desk-chrome.test.ts`](https://github.com/JordyNicholas/Intro/blob/45da3db/src/lib/ux/desk-chrome.test.ts) — `border-radius: 0`
  - [`src/lib/ux/shared-controls.test.ts`](https://github.com/JordyNicholas/Intro/blob/45da3db/src/lib/ux/shared-controls.test.ts) — hex dos tokens e `min-height:48px` (alvo 48px **permanece** como contrato novo)
- Código, tokens, fonte e `uno.config.ts` (`borderRadius.md = 2px`, verificado) mudam em PRs posteriores (U-F2-*). `ux-conventions.md` não foi relido para este ADR além do que já consta no plano **[N no plano]**; notices → snackbar etc. ficam para esses PRs.
- **Tamanho do trabalho** (plano v3.6, não reestimado aqui): backlog UX/UI caminho A ≈ **197,3 d**; variante `m3-svelte` ≈ **189,1 d**. Fase 2 (tokens + componentes): ≈ **34,5 d** no A vs ≈ **26,3 d** com `m3-svelte`. Custo inicial do A no §2.1: **8–12 componentes próprios**. Programa UX+Eng+QA ≈ 288–323 d de esforço. Risco R3 (perda de diferenciação visual) **aceito** pelo Jordy em favor do open source.
- **Híbrido** (visual `m3-svelte` + Bits só onde faltar): o spike não estimou dias; este ADR **não inventa** essa cifra. Não é o caminho adotado.

Proibições hoje cobertas por teste (sem `prefers-color-scheme` no CSS, sem `backdrop-blur`, gradientes só na landing): o plano §0.2 **propõe manter as três** `[I]`. Não é decisão do Jordy; fica como proposta até U-F2-2.

---

## Regras de `branding.md`: revogadas, mantidas, em aberto

Fonte: [`docs/reference/branding.md`](https://github.com/JordyNicholas/Intro/blob/45da3db/docs/reference/branding.md) nesta `main` (`45da3db`). O plano v3.6 citava o mesmo arquivo em [`67af644`](https://github.com/JordyNicholas/Intro/blob/67af644/docs/reference/branding.md); `git diff 67af644 HEAD -- docs/reference/branding.md` está vazio neste checkout.

Destinos da coluna da direita = plano §0.2, conferidos contra o arquivo real. Linhas presentes no arquivo e **ausentes** do §0.2 (Ink, Mark) entram na tabela **sem inventar destino**.

| Regra atual (seção do `branding.md`) | Destino na v2 (após ratificação) |
| ------------------------------------ | -------------------------------- |
| **Status** “Locked for v1 identity” | Reabrir. Neste PR: **em revisão**, com link para este ADR. Depois da ratificação: identidade v2 Material 3 |
| *Visual kit* · **Metaphor** “Document desk — ink, paper, first line of a letter” | Vira narrativa de produto, não regra visual |
| · **Canvas** “Warm paper / vellum (`--canvas`)… not flat white” | Superfícies tonais geradas da semente (`surface`, `surface-container*`) |
| · **Ink (primary text)** “Deep slate / near-black (`--ink`)” | **Não listada como linha própria no §0.2.** O mapa de tokens do plano §2.2 aponta `--ink` → `on-surface` (valores do gerador) |
| · **Accent** “steel-blue (`--accent`, e.g. `#1e4d6b` light)” | Vira a **semente** do esquema M3 (`primary` é derivado, não igual ao hex) |
| · **Dark mode** “System / Light / Dark… `.paper-sheet` stays light” | **Mantida** (toggle e `paper-sheet` clara); os valores passam a vir do gerador |
| · **Secondary** “hairline borders… not card grids” | `outline-variant` + containers tonais; cards permitidos |
| · **Type — brand** “display serif (e.g. Newsreader)” | **Revertida na UI:** Roboto Flex + escala M3. **Wordmark: em aberto** (ver abaixo) |
| · **Type — UI** “Same serif family… Avoid Inter / Roboto / Arial” | **Revertida:** Roboto Flex, escala tipográfica M3 |
| · **Mark** “Static opening line / doorway glyph + wordmark lockup” | **Não listada no §0.2** além do wordmark. Glifo/lockup: **em aberto** (não decidido neste ADR) |
| · **Atmosphere** “paper grain / ink wash” | Remover (opcional só na landing) |
| · **Motion** “Working screens stay still… opacity only” | Manter `prefers-reduced-motion` e durações curtas; liberar transições padrão do M3 (container, estado) |
| · **Controls** “primary = solid rectangle (sharp corners); secondary = underline” | Conjunto de botões M3 (filled, tonal, outlined, text, elevated) e shape scale M3 |
| · **Errors** “Never solid filled danger bars” | **Revertida:** error container permitido (`error-container` / `on-error-container`) |
| *Hard rule* **#4** “Cards sparingly — only with an interaction” | Cards (selecionáveis, de lista) e FAB onde fizerem sentido |
| *Hard rules* **#1** (sem gradiente roxo/IA), **#2** (sem teal do Flux), **#3** (landing brand-first), **#5** (um sistema de marca) | **Mantidas** |
| *Token sketch* (`--canvas`, `--ink`, `--accent`, `--rule`, `--danger`…) | Mapa para `--md-sys-*` (plano §2.2), aliases na transição |
| *Logotype* · **Wordmark** “Display serif, tracking tight” | **Em aberto** — pergunta 4 do §7.2 |
| *Logotype* · **Tile** do favicon | **Em aberto** (mesma pergunta 4) |
| *Shell* · “Mobile: floating/island nav”; tap ≥ 44px | Navigation Bar (compact) e Rail (medium+). `branding.md` diz ≥ **44px**; os testes de contrato exigem **48px** (verificado em `shared-controls.test.ts`). Plano §0.2: alvo **48px mantido** |

---

## Resultado do spike U-F0-2

**Relatório:** [`spike/u-f0-2/RELATORIO.md`](https://github.com/JordyNicholas/Intro/blob/ux/spike-u-f0-2-bitsui-vs-m3svelte/spike/u-f0-2/RELATORIO.md) na branch `ux/spike-u-f0-2-bitsui-vs-m3svelte`, commit [`2ca8889`](https://github.com/JordyNicholas/Intro/commit/2ca8889) (16/10/2026). Sem PR. Diretório isolado; `src/` do Intro não foi alterado.

**Validação QA:** leitura dos logs/`evidence/` na mesma data (sem reexecutar o spike). Veredito QA: **OK com ressalvas**. O texto abaixo segue essa validação, **não** as duas notas do relatório que o QA pediu para não copiar (critério 1 do B' como “FALHA”; critério 3 do A como “PASSA” no piso).

**Recomendação (caminho A), texto alinhado ao QA:**

> Caminho A escolhido. Motivo principal: as Tabs do `m3-svelte` não seguem o padrão APG (falha estrutural de teclado/ARIA, critério 5) e o piso de CSS do webkit2gtk não foi verificado para nenhuma opção (critério 3, pendente de teste manual). O B' passa nos critérios 1 (com pin no `overrides`; aviso de peer no Bun), 2, 4 (leitura dos LICENSE; parecer do Jordy pendente) e 7. Custo do A: 8–12 componentes próprios (estimativa do plano §2.1).

Não se adiciona `m3-svelte` nem `vite-plugin-functions-mixins` ao app. O repositório da lib pode servir de referência visual (Apache-2.0). Stepper, Alert/Banner e o Snackbar com as regras de a11y do Intro são próprios em qualquer caminho (plano §2.1).

### Placar (passa / falha / não verificado)

O plano pede passa/falha. O relatório usou “PARCIAL”; aqui isso vira **passa**, **falha** ou **não verificado**. Critérios 1–9 = plano v3.6 §2.1.

| # | Critério | A. Bits UI + próprio | B'. m3-svelte |
| - | -------- | -------------------- | ------------- |
| 1 | Vite 8: `bun install` limpo + `vite build` (ou pin sustentável) | **Passa.** Bun e npm exit 0; Vite 8.3.4; bits-ui 2.19.5 | **Passa** pelo método do plano: Bun install exit 0 (aviso de peer `vite@^7.2.4`); `vite build` exit 0; `overrides` npm resolve o ERESOLVE (testado no spike). npm **sem** pin dá ERESOLVE — **risco** (o repo tem `package-lock.json` e `bun.lock`), **não** falha do critério |
| 2 | SSR / SvelteKit | **Passa** | **Passa** |
| 3 | WebKit: Playwright **e** webkit2gtk mais antigo, WebView2, WKWebView | **Não verificado** no piso. Playwright WebKit **27.2**: 8/8. Esse motor está **muito acima** do piso Tauri (~webkit2gtk 2.36 ≈ Safari 16) | **Não verificado** no piso. Playwright: placar **honesto 7/8** (ver critério 5). Risco de CSS Expressive **inferido** da lib (QA confirmou no pacote `m3-svelte@7.2.1` a presença de `linear(`, `oklch(from …)`, `calc(infinity`, `@starting-style`, `anchor-name`; as **contagens** 8/23/1 do relatório **não** estão em `evidence/` — não re-verificadas aqui) |
| 4 | Licença + parecer do Jordy | **Passa** na leitura: bits-ui MIT; MCU Apache-2.0 | Textos: **passa** (`Apache-2.0 OR GPL-3.0-only`; escolha Apache, compatível com o MIT do Intro). **Parecer do Jordy: pendente** (não avaliado). GitHub API marca `NOASSERTION` (consta do plano; não re-verificado aqui) |
| 5 | a11y (axe + teclado no roteiro) | **Passa** no que o harness rodou: 8/8 WebKit, axe 0 serious/critical. Cobertura incompleta — ver [pendências](#pendentes-não-avaliados) | **Falha** estrutural: Tabs **sem** `role="tab"` / `tablist` / `aria-selected` (radios+labels; timeout no teste APG). **Não** contar o TextField: o 6/8 do relatório inclui um timeout ao clicar no *texto* do label (`pointer-events: none`); o campo é usável — artefato do Playwright. Placar honesto: **7/8**, falha real só Tabs. axe 0 violações (Dialog/Snackbar **fechados/ausentes** no axe — limite do harness) |
| 6 | Tokens e fonte | **Passa.** Semente `#1e4d6b` → `--md-sys-*`; Roboto Flex OFL-1.1. Spike: `primary` claro `#276389`, escuro `#96cdf8`, `surface` `#f7f9ff` / `#101417` | **Passa.** Alias `--m3c-*` + snippet `--m3-density`; Roboto Flex no lugar de Google Sans Flex |
| 7 | UnoCSS | **Passa** | **Passa** (preset oficial + atalho `state-layer`) |
| 8 | Vendoring / sustentação | **Passa** como via sustentável (MIT, vários contribuidores). Vendorar os 977 arquivos de `dist/` do Bits UI **não** é o caminho prático | Vendorar os `.svelte` **é viável**, mas depende de `vite-plugin-functions-mixins` (peer Vite 7). Um mantenedor (números de ★/commits do relatório **não** estão em `evidence/` — não re-verificados). Não é o motivo da escolha A |
| 9 | Bundle ≤ orçamento U-F2-15 | **Não verificado** — U-F2-15 ainda não tem teto numérico. Medido no harness: JS+CSS gzip **54 079 B** | **Não verificado** (mesmo teto inexistente). Medido: **47 596 B** gzip. Leve vantagem B' no harness; ver viés abaixo |

Regra de §2.1: *m3-svelte vence se 1–4 passarem **e** o axe (5) não tiver falha estrutural.* 1–4 do B' passam (4 sem parecer do Jordy). O critério 5 **tem** falha estrutural (Tabs). Default conservador do plano (dúvida ⇒ A) e piso de CSS não verificado reforçam A. O critério 1 **não** é o motivo.

### Viés do harness (registrar)

No caminho A **só Dialog e Tabs vêm do Bits UI**. Button, TextField e Snackbar foram **escritos à mão** no spike (a mesma mão que redigiu o relatório). O B' usou os componentes da lib como vêm.

Consequências:

- O A foi afinado (contraste da aba 3,57:1 corrigido; `data-testid` nos tabs). O B' não teve ajuste equivalente; o teste de Tabs cai em `[role="tab"]` **ou** `data-testid="tab-one"` — o B' não expõe o testid.
- O **bundle do A é piso**, não empate: os widgets próprios do harness são mínimos (sem densidade, variantes, animação). O A final (8–12 componentes) terá mais JS/CSS do que os 54 kB medidos.
- O teste de Dialog chamado “focus trap” só verifica abrir, Esc e retorno do foco — **não** Tab/Shift+Tab.

Nenhum desses vieses inverte a recomendação A (a falha APG das Tabs do B' é real).

### Pendentes (não avaliados)

| Pendência | Por quê | Para onde |
| --------- | ------- | --------- |
| **Piso webkit2gtk / Tauri** | Playwright WebKit 27.2 ≠ Ubuntu 22.04 webkit2gtk 2.36 ≈ Safari 16; WebView2 e WKWebView **não** rodaram | Gate abaixo; U-F0-8 / Q-F0 |
| **Parecer do Jordy sobre licença** | Plano §2.1 exige parecer; o spike só leu os LICENSE | Jordy; U-F0-10 (NOTICE) |
| **Orçamento de bundle U-F2-15** | Item ainda sem teto; os números do spike são informativos | U-F2-15 |
| Tema escuro, `forced-colors`, `prefers-reduced-motion` | Harness só no tema claro; sem essas media queries | Testes **obrigatórios** em U-F0-8 / Q-F0 |
| Tab / Shift+Tab e trap do Dialog | Não exercitados (só Esc + retorno de foco) | Idem |
| Menu | Fora do roteiro dos 5 blocos | Idem, se o ADR de componentes cobrir Menu |
| axe com Dialog/Snackbar visíveis | axe rodou com Dialog fechado e sem Snackbar | Idem |
| Leitor de tela | Não coberto (declarado no spike) | QA / RC |
| `vite dev` quebrado no isolado (Vite 8.3.4 + Rolldown) | Afirmação do relatório **sem** log em `evidence/` — **não verificado** aqui; não é discriminante de biblioteca | Fora deste ADR |

---

## Critério de revisão

Para **merge deste ADR** (docs only, status Proposto → Aceito pela ratificação do Jordy):

1. Jordy confirma a decisão B (visual M3 padrão, Roboto Flex na UI, semente = acento atual) e o caminho A de biblioteca.
2. A tabela de regras bate com `docs/reference/branding.md` (fonte). Hard rules 1, 2, 3 e 5 seguem mantidas.
3. Wordmark e tipografia de PDF/DOCX continuam **em aberto**.
4. O resumo do spike **não** trata o critério 1 do B' como falha.

**Gate de aceite da escolha de biblioteca** (depois deste ADR, **antes de congelar tokens / U-F2-2**; estimativa QA ≈ **0,5–1,0 d**):

1. Empacotar o harness do **caminho A** em **Tauri 2** no **Ubuntu 22.04 (webkit2gtk 2.36)**, no **macOS mais antigo suportado (WKWebView)** e no **Windows (WebView2)**.
2. Roteiro de **12 linhas**, temas **claro e escuro:** renderização dos tokens; Dialog abre, Esc fecha, Tab/Shift+Tab preso, foco volta; Tabs com setas, Home e End; TextField (clique no label e no campo); Snackbar (texto e fechamento); `prefers-reduced-motion` e `forced-colors` (onde o SO permite); screenshot de cada tela.
3. Em paralelo, **auditoria estática de CSS** do bundle (alvo **Safari 16.0**: stylelint `no-unsupported-browser-features` ou `caniuse`) e `grep` das funções, com comando e resultado em evidência.
4. Cobertura que o spike não testou (tema escuro, `forced-colors`, `reduced-motion`, Tab/Shift+Tab e trap do Dialog, Menu) entra como **testes obrigatórios** em **U-F0-8 / Q-F0**.

Enquanto o gate não rodar, o piso WebKit/Tauri permanece **não verificado** para A e para B'.
