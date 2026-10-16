# Spike U-F0-2 — Bits UI + próprio × m3-svelte

**Item:** U-F0-2 do plano M3 v3.5, §2.1.  
**Branch:** `ux/spike-u-f0-2-bitsui-vs-m3svelte` (somente esta; sem PR).  
**Data das medições:** 16/10/2026.  
**Escopo:** diretório isolado `spike/u-f0-2/`. Nenhum arquivo de `src/` do Intro foi alterado.  
**Stack do harness:** SvelteKit 2.70.3 + Svelte 5.57.2 + Vite 8.3.4 + UnoCSS 66.11.0 + Bun 1.4.3 (alinhado ao Intro; o `sv create` atual puxa Kit 3 — foi pinado de volta para Kit 2).  
**Roteiro idêntico:** Dialog, TextField, Tabs, Snackbar, Button.

**Recomendação: caminho A (Bits UI + componentes próprios + tokens `@material/material-color-utilities`).**  
O caminho B' (`m3-svelte`) não vence a regra de decisão de §2.1: o critério 1 não instala com npm sem workaround; o critério 3 carrega CSS que o webkit2gtk antigo do Tauri provavelmente não cobre; o critério 5 tem lacunas estruturais de teclado/ARIA em Tabs e Snackbar. Axe ficou limpo nos dois, o SSR funcionou nos dois, a licença Apache do m3-svelte é aceitável, e o bundle do B' é um pouco menor — não chega para virar a decisão.

---

## 0. Como ler este relatório

Cada critério é **PASSA / FALHA / PARCIAL**. Números abaixo foram medidos nesta sessão (logs em `evidence/`). Nada foi inventado. U-F2-15 ainda não tem orçamento numérico — o critério 9 só registra o que o harness pesou.

| # | Critério | A. Bits UI + próprio | B'. m3-svelte |
|---|---|---|---|
| 1 | Vite 8 sem `--legacy-peer-deps` | **PASSA** | **FALHA** (npm ERESOLVE). Bun instala com aviso de peer. `overrides` npm funciona (pin sustentável) |
| 2 | SSR / SvelteKit | **PASSA** | **PASSA** |
| 3 | WebKit (Playwright) | **PASSA** (WebKit 27.2) | **PARCIAL** — Playwright OK; CSS `linear()`, `oklch(from …)`, `calc(infinity)` no CSS gerado |
| 4 | Licença | **PASSA** (MIT + Apache-2.0 do MCU) | **PASSA** — `Apache-2.0 OR GPL-3.0-only`; escolhemos Apache |
| 5 | a11y (axe + teclado) | **PASSA** — 8/8 WebKit, axe 0 serious/critical | **PARCIAL** — axe 0 violations; Tabs não são APG; Snackbar sem `aria-live` |
| 6 | Tokens / fonte | **PASSA** — semente `#1e4d6b` → `--md-sys-*`; Roboto Flex OFL-1.1 | **PASSA** — alias `--m3c-*` + snippet oficial `--m3-density`; Roboto Flex no lugar de Google Sans Flex |
| 7 | UnoCSS | **PASSA** | **PASSA** (preset oficial + atalho `state-layer`) |
| 8 | Vendoring / 1 mantenedor | **PASSA** (risco menor: 3,6k★, vários contribuidores) | **PARCIAL** — fácil vendorar `.svelte`; 1 mantenedor (KTibow 819 commits) |
| 9 | Bundle | **medido** JS+CSS **54 079 B gzip** | **medido** JS+CSS **47 596 B gzip** (menor). U-F2-15 sem teto numérico |

**Regra de §2.1 aplicada:** *m3-svelte vence se 1–4 passarem e o axe (5) não tiver falha estrutural; se 1, 3 ou 4 falharem sem saída → caminho A.*  
1 falha no instalador npm; 3 não tem saída verificada para o webkit2gtk mais antigo. **Caminho A.**

---

## 1. Vite 8 — instala e builda sem `--legacy-peer-deps`

### Caminho A — PASSA

- `bun install` em `path-a/`: **146 pacotes, 2,57 s, exit 0.** Vite resolvido: **8.3.4**. bits-ui **2.19.5**. Sem aviso de peer. Log: `evidence/path-a-bun-install.log`.
- `npm install` (cópia limpa, sem `--legacy-peer-deps`): **151 pacotes, exit 0.** Log: `evidence/path-a-npm-install.log`.
- `vite build`: **exit 0.** Client + SSR. Log: `evidence/path-a-vite-build.log`.

### Caminho B' — FALHA no critério como escrito; build passa no Bun

- `bun install` em `path-b/`: **135 pacotes, 3,00 s, exit 0**, com  
  `warn: incorrect peer dependency "vite@8.3.4"`.  
  Peer de `vite-plugin-functions-mixins@0.4.1`: `vite@^7.2.4`. Log: `evidence/path-b-bun-install.log`.
- `npm install` limpo **sem** `--legacy-peer-deps`: **ERESOLVE, exit 1.**  
  `peer vite@"^7.2.4" from vite-plugin-functions-mixins@0.4.1` vs `vite@8.3.4`.  
  Log: `evidence/path-b-npm-install.log`. Reproduz o achado de `m3-libs.md`.
- Pin sustentável testado: `overrides["vite-plugin-functions-mixins"].vite = "$vite"` → `npm install` **exit 0** (38 pacotes no mínimo). Log: `evidence/path-b-npm-overrides.log`.
- `vite build` (Bun, com o plugin): **exit 0.** Sem o snippet `--m3-density` no `app.css` do app: **104** avisos `Unknown function --m3-density`. Com o snippet oficial do `src/app.css` do m3-svelte: **0** avisos. Logs: `evidence/path-b-vite-build.log`, `path-b-vite-build-density.log`.

**Nota (os dois caminhos):** `vite dev` com Vite **8.3.4** falhou neste ambiente (`Could not resolve 'node:module' … Tsconfig not found` no otimizador Rolldown). `vite build` + `vite preview` funcionaram. Não é discriminante de biblioteca.

---

## 2. SSR / SvelteKit — ambos PASSA

Servidor: `vite preview` após `vite build` (adapter-auto; preview do Kit).

| | A | B' |
|---|---|---|
| HTTP | `200 OK` | `200 OK` |
| HTML sem JS contém `data-ssr-marker` | `u-f0-2-path-a` (5211 B) | `u-f0-2-path-b` (4531 B) |
| “Ação primária”, “Nome”, “Abrir diálogo”, “Mostrar aviso” no HTML | sim | sim |
| Playwright `javaScriptEnabled: false` | passou | passou |
| Hidratação (clique no Button incrementa) | passou | passou |

Artefatos: `evidence/ssr/path-a.html`, `evidence/ssr/path-b.html`. Sem flash relevante no HTML inicial — os cinco blocos já vêm no SSR. O Dialog do m3-svelte usa `<dialog>` + `showModal()` no cliente (`$effect`); o markup do diálogo sai no HTML, fechado até hidratar.

---

## 3. WebKit — A PASSA; B' PARCIAL

- Playwright **1.64.1**, browser **WebKit 27.2** (`AppleWebKit/605.1.15 … Version/27.2 Safari/605.1.15`).
- Caminho A: **8/8** testes WebKit, 4,6 s. Log: `evidence/e2e-path-a.log`.
- Caminho B': **6/8** (falhas: clique no texto do label flutuante do TextField; Tabs sem `role="tab"`). Dialog Esc, Button, Snackbar visível, SSR e axe rodaram. Log: `evidence/e2e-path-b.log`.

**Não testado nesta sessão:** webkit2gtk do Tauri, WebView2, WKWebView. A tabela Tauri (Ubuntu 22.04 ≈ webkit2gtk 2.36 ≈ Safari 16.0) continua [N] de runtime.

CSS **no bundle gerado** (grep no client CSS):

| Feature | A | B' | Piso aproximado |
|---|---|---|---|
| `linear()` (easing M3 Expressive) | 0 | **8** | Safari 17.2+ |
| `oklch(` / `oklch(from …)` | 0 | **23** | relative color: Safari 16.4+ |
| `calc(infinity * 1px)` (`--m3-shape-full`) | 0 | **1** | `infinity` em `calc`: Safari recente (18.x) |
| `light-dark(`, `@starting-style`, anchor | 0 | 0 neste harness | — |

No Playwright 27.2 o B' **renderizou**. No webkit2gtk ≈ Safari 16 essas três features do B' são o risco do critério 3. O caminho A controla o piso (sem essas funções).

---

## 4. Licença — ambos PASSA

Lidos os arquivos em `node_modules` (cópias em `evidence/licenses/`).

| Pacote | Versão | `package.json` + LICENSE |
|---|---|---|
| bits-ui | 2.19.5 | **MIT** (Copyright 2023 Hunter Johnston) |
| `@material/material-color-utilities` | 0.4.0 | **Apache-2.0** |
| m3-svelte | 7.2.1 | **`Apache-2.0 OR GPL-3.0-only`**. Cabeçalho: *“This library is dual-licensed under Apache 2.0 and GPL 3.0. SPDX-License-Identifier: Apache-2.0 OR GPL-3.0-only”* + texto Apache + texto GPL. GitHub API ainda marca `NOASSERTION` / `Other`. |
| `vite-plugin-functions-mixins` | 0.4.1 | MIT |
| `@ktibow/material-color-utilities-nightly` | 0.4.1772748028000 | Apache-2.0 |
| `@fontsource-variable/roboto-flex` | 5.3.0 | **OFL-1.1** |

**Escolha para o Intro (MIT):** Apache-2.0 do m3-svelte. Compatível. NOTICE: se vendorar, copiar o LICENSE e declarar Apache-2.0. Parecer jurídico formal continua fora deste spike (como o plano [N]).

---

## 5. a11y — A PASSA; B' PARCIAL

`@axe-core/playwright` 4.14.0, tags wcag2a/aa + 2.1 + 2.2. JSON: `evidence/axe-path-a.json`, `evidence/axe-path-b.json`.

### Caminho A (Bits UI + próprio)

| Componente | Teclado / ARIA | axe |
|---|---|---|
| Button | clique + hidratação OK | 0 |
| TextField | `<label for>` foca o input; digitação OK | 0 |
| Tabs | `role="tab"` / `aria-selected`; ArrowRight troca | 0 |
| Dialog | abre, Esc fecha, foco volta ao trigger | 0 |
| Snackbar | `role="status"` / `alert` por tom; erro não tem dismiss automático | 0 |

axe: **`violations: []`, `seriousCount: 0`, `incomplete: []`.** Suite: **8/8**.

(Ajuste de spike: a aba ativa com `text-primary` sobre o cinza nativo do `<button>` deu contraste 3,57:1 na primeira corrida; fundo `bg-surface` + `text-on-surface` corrigiu. É o tipo de detalhe que o caminho A assume como nosso.)

### Caminho B' (m3-svelte)

| Componente | Achado |
|---|---|
| Button | hidrata, clique OK |
| TextField | `label for` existe, mas o label flutuante tem `pointer-events: none` e o `<input>` intercepta o clique no texto “Nome” (timeout 60 s no teste). Campo em si é usável. |
| Tabs | **radios + labels**, sem `role="tab"` / `tablist`. Arrow do padrão APG não se aplica. Timeout ao procurar `[role="tab"]`. |
| Dialog | `<dialog role="alertdialog">` + `showModal()`; Esc fechou no teste. Headline é `<p>`, sem `aria-labelledby`. |
| Snackbar | texto aparece; **sem `role="status"`/`aria-live`** no `Snackbar.svelte` / `SnackbarItem.svelte`. Timeout padrão 4 s também no tom de erro (conflita com WCAG 2.2.1 / regra do Intro). |

axe: **`violations: []`, `seriousCount: 0`**. `incomplete` só contraste do TextField vazio / label sobreposto — não conta como violation.  
**Falha estrutural de teclado/ARIA:** Tabs e Snackbar. A regra de §2.1 fala em “axe sem falha estrutural”; o axe passou, o roteiro de teclado não.

O plano já previa Snackbar próprio em qualquer caminho. Tabs do m3-svelte teriam de ser envelopadas ou trocadas se o Intro quiser APG.

---

## 6. Tokens e fonte — ambos PASSA

Gerador: `bun spike/u-f0-2/scripts/gen-m3-tokens.mjs` com **MCU oficial 0.4.0** (não o fork nightly), `SchemeTonalSpot` + `MaterialDynamicColors`, semente **`#1e4d6b`** (`--accent` claro do Intro).

Valores medidos (`shared/tokens-values.json`):

| | light | dark |
|---|---|---|
| primary | `#276389` | `#96cdf8` |
| surface | `#f7f9ff` | `#101417` |

O `primary` **não** é a semente (esperado; mesmo fenômeno de `#6750A4` → `#65558f` na pesquisa).

- A: `--md-sys-color-*` no CSS gerado; `--md-ref-typeface-*: 'Roboto Flex Variable', …`.
- B': os mesmos valores como `--m3c-*` + alias `--md-sys-*`. Papéis `*-container-subtle` (só no nightly do m3-svelte) aproximados com `color-mix`. Fonte: **`--m3-font` sobrescrito para Roboto Flex** (o default da lib em `styles.css` continua *Google Sans Flex* no `@layer tokens`; a regra não-camada do nosso snippet ganha).
- Snippet `--m3-density` (oficial, `KTibow/m3-svelte` `src/app.css`): necessário para o plugin registrar a função. Sem ele o build avisa e `height` fica inválido. Não é hack de token; é setup da lib.

**Google Sans Flex (default do m3-svelte):** disponível em `@fontsource-variable/google-sans-flex@5.3.2`, licença **OFL-1.1** (Google Fonts: liberada em nov/2025). Não bloqueia o B'. O spike usou Roboto Flex nos dois, como pede o plano.

Fonte no client: 6 woff2 (latin, latin-ext, cyrillic, cyrillic-ext, greek, vietnamese), **105 052 B** iguais nos dois (`@fontsource-variable/roboto-flex/wght.css`). O plano pede só latin + latin-ext no U-F2-3 — este harness importou o CSS default do eixo `wght` (todos os subsets).

---

## 7. UnoCSS — ambos PASSA

- A: `uno.config.ts` com tokens `--md-sys-*`, breakpoints M3 (600/840/1200/1600), atalho `state-layer` (8%/10%/10%). Build emitiu as classes do harness (`btn-m3-filled`, `bg-surface`, `rounded-xl`, …).
- B': `presetUno()` + `m3-svelte/etc/unocss-preset` + o mesmo `state-layer`. Build emitiu `transition` mapeado para `--m3-easing` e breakpoints 600/840/1200/1600. Conviveu com o preset da lib sem quebrar o build.

Não houve conflito que impedisse o harness. Atalhos `btn-primary` do Intro não foram portados (spike isolado).

---

## 8. Vendoring / sustentação — A PASSA; B' PARCIAL

Dados GitHub API, 16/10/2026:

| | bits-ui | m3-svelte |
|---|---|---|
| ★ | 3612 | 464 |
| `pushed_at` | 2026-10-03 | 2026-10-04 |
| issues abertas | 97 | 9 |
| Top commits | huntabyte 977; bots + 3 humanos (25/18/14) | **KTibow 819**; dependabot 84; dois humanos 11 |

Inspeção local:

- bits-ui: **5,5 MB**, **977** arquivos em `dist/` (JS compilado, não `.svelte` fonte). Dialog/Tabs puxam floating-ui etc. Vendorar = copiar `dist` + NOTICE MIT, ou reimplementar em cima da API.
- m3-svelte: **1,6 MB**, **146** arquivos, **54** `.svelte` fonte. Os 5 do roteiro são arquivos únicos + `Icon`/`SnackbarItem`/`layer`. Vendorar é copiar esses `.svelte` + `styles.css` + NOTICE Apache-2.0. **Dependência dura:** `vite-plugin-functions-mixins` (`@apply --mixin`, `--translucent()`, `--m3-density()`). Sem o plugin o CSS da lib não fecha.

Risco de 1 mantenedor: **confirmado no B'**. No A o risco existe (Hunter) mas o volume de uso e o código MIT compilado diluem. Se o critério 1 falha e o 8 é “vendorável”, §2.1 sugere híbrido: vendorar o visual do m3-svelte e Bits só no que faltar. Tabs/Snackbar do m3-svelte *já* faltam no contrato de a11y do Intro — o híbrido cairia em “visual B + comportamento A”, que é trabalho parecido com o caminho A.

---

## 9. Bundle — medido; U-F2-15 sem teto

Cliente SvelteKit do harness (`scripts/measure-bundle.mjs`, pasta `.svelte-kit/output/client`, sem source maps). JSON: `evidence/bundle-path-a.json`, `evidence/bundle-path-b.json`.

| | A | B' |
|---|---|---|
| JS (9 files) | 144 769 B / **50 940 B gzip** | 103 381 B / **40 406 B gzip** |
| CSS | 12 049 B / **3 139 B gzip** (1 file) | 32 836 B / **7 190 B gzip** (2 files) |
| **JS+CSS gzip** | **54 079 B** | **47 596 B** |
| Fonte Roboto Flex (6 woff2) | 105 052 B (gzip ~igual; já comprimido) | idem |
| Total client (com fonte) gzip | 160 077 B | 153 606 B |

O B' é **~6,5 kB gzip** mais leve no JS+CSS (CSS da lib é maior; JS da página é menor). A pesquisa (`m3-libs.md`) mediu só pedaços de componente (32 kB vs 23+3,7 kB) — ordem de grandeza compatível, números deste spike incluem runtime SvelteKit do harness.

U-F2-15 (“orçamento de bundle medido”) **ainda não existe como número**. Nenhum dos dois “estoura” um teto que não foi definido. Critério 9: **empate informado**, leve vantagem B'.

---

## Recomendação

**Adotar o caminho A** no ADR U-F0-1:

1. Bits UI (MIT) para Dialog e Tabs (foco, trap, Esc, APG) — 8/8 no WebKit + axe limpo.
2. Button, TextField e Snackbar próprios com tokens `--md-sys-*` gerados por MCU oficial no Bun (script deste spike é o embrião de U-F2-1).
3. Roboto Flex via `@fontsource-variable/roboto-flex` (OFL-1.1); no U-F2-3 importar só `latin` + `latin-ext` + eixo `wght`.
4. UnoCSS do Intro + atalho `state-layer`.
5. **Não** adicionar `m3-svelte` nem `vite-plugin-functions-mixins` ao `package.json` do app. Usar o repo como referência visual (Apache-2.0).

**Por que não B' agora:** npm ERESOLVE no Vite 8; CSS Expressive no piso do webkit2gtk; Tabs/Snackbar fora do contrato a11y; um mantenedor. O pin `overrides` e o vendor dos `.svelte` existem, mas o Intro ainda reescreveria Tabs e Snackbar.

**Híbrido (não recomendado neste spike):** vendorar Button/TextField/Dialog do m3-svelte e Bits no Tabs. Custo parecido com A e mantém o plugin de CSS custom. Só faria sentido se o Jordy quiser fidelidade Expressive *já* e aceitar o pin do Vite.

**Stepper** (fora do roteiro): próprio nos dois caminhos, como §2.1 já diz.

---

## O que este spike não cobriu

- Tauri / webkit2gtk / WKWebView / WebView2 reais (só Playwright WebKit 27.2).
- `vite dev` (quebrado nos dois com Vite 8.3.4 + Rolldown neste isolado).
- Leitor de tela (só axe + teclado).
- Parecer jurídico além da leitura do LICENSE.
- Orçamento numérico U-F2-15, CLS, só-latin da fonte.
- Issue #72 (formatação) — ignorada, como pedido.

---

## Reprodução

```bash
# A
cd spike/u-f0-2/path-a && bun install && bun run build && bun run preview
# B'
cd spike/u-f0-2/path-b && bun install && bun run build && bun run preview
# e2e WebKit (depois do build)
cd spike/u-f0-2 && bun install && bunx playwright install webkit
SPIKE_PATH=a bunx playwright test
SPIKE_PATH=b bunx playwright test
```
