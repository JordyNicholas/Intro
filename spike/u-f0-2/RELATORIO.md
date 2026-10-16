# Spike U-F0-2 — Bits UI + próprio × m3-svelte

**Item:** U-F0-2 do plano M3 v3.5 §2.1 (9 critérios + regra de decisão).  
**Branch:** `ux/spike-u-f0-2-bitsui-vs-m3svelte` (somente esta; **sem PR**).  
**Datas:** medições originais 16/10/2026; correção QA (itens 1–8) na mesma data.  
**Escopo:** diretório isolado `spike/u-f0-2/`. Nenhum arquivo de `src/` do Intro foi alterado.  
**Stack do harness:** SvelteKit 2.70.3 + Svelte 5.57.2 + Vite 8.3.4 + UnoCSS 66.11.0 + Bun 1.4.3.  
**Roteiro idêntico:** Dialog, TextField, Tabs, Snackbar, Button.  
**Graus usados:** **PASSA / FALHA / PENDENTE / NÃO VERIFICADO**. Não há grau “PARCIAL”.

**Recomendação: caminho A (Bits UI + componentes próprios + tokens `@material/material-color-utilities`).**  
Motivo principal (regra de §2.1): as Tabs do `m3-svelte` **não expõem `role="tab"`** (falha estrutural de teclado/ARIA, critério 5, reproduzida no WebKit). O piso de CSS do webkit2gtk **não foi verificado** para nenhuma opção (critério 3, pendente). O B' **passa** no critério 1 pelo método do plano (`bun install` + `vite build`, com pin sustentável). Default conservador do plano (dúvida ⇒ A) permanece.

Texto sugerido para o ADR U-F0-1: *Caminho A escolhido. Motivo principal: as Tabs do `m3-svelte` não seguem o padrão APG (falha estrutural de teclado/ARIA, critério 5) e o piso de CSS do webkit2gtk não foi verificado para nenhuma opção (critério 3, pendente de teste manual). O B' passa no critério 1 (com pin no `overrides`; aviso de peer no Bun), no 2 e no 7. Os critérios 3, 4 (parecer do Jordy) e 9 (orçamento U-F2-15) ficam pendentes. Custo do A: 8–12 componentes próprios ≈ 22,0 d [E] (U-F2-4…18 do plano). Híbrido descartado: ≈ 15–18 d [E].*

---

## 0. Critérios do plano (limiares) e placar

Reproduzidos de §2.1. Medição = o que o plano pede. O que não foi medido fica **PENDENTE** ou **NÃO VERIFICADO**.

| # | Critério (passa / falha) | Como medir (plano) | A | B' |
|---|---|---|---|---|
| 1 | Vite 8: instala e builda **sem** `--legacy-peer-deps` (ou **patch/pin sustentável** do `vite-plugin-functions-mixins`) | `bun install` limpo + `vite build` | **PASSA** | **PASSA** (Bun + build; pin `overrides` testado). npm puro ERESOLVE = **observação**, não falha do critério |
| 2 | SSR: renderiza no SvelteKit sem erro nem flash relevante; hidrata | `vite build` + `vite preview`, JS desligado e ligado | **PASSA** | **PASSA** |
| 3 | WebKit: Playwright **e** webkit2gtk mais antiga suportada; WebView2 e WKWebView | projeto WebKit (U-F0-8) + matriz Tauri | **PENDENTE** | **PENDENTE** |
| 4 | Licença: `Apache-2.0 OR GPL-3.0-only` aceita escolhendo Apache-2.0; NOTICE definido | leitura do LICENSE + **parecer do Jordy** | **PENDENTE** | **PENDENTE** |
| 5 | A11y: axe 0 serious/critical e teclado ok (foco, trap, Esc) | `@axe-core/playwright` + roteiro de teclado | **PASSA** (com lacunas listadas em §7) | **FALHA** (Tabs sem `role="tab"`) |
| 6 | Tokens e fonte: esquema da semente + Roboto Flex sem hack | tema gerado + alias | **PASSA** | **PASSA** |
| 7 | UnoCSS: convive com `uno.config.ts` do Intro | build com os dois | **PASSA** | **PASSA** |
| 8 | Sustentação: dá para vendorar os componentes usados com NOTICE | inspeção dos arquivos | **PASSA** | **PASSA** (`.svelte` vendoráveis; plugin continua sendo dependência) |
| 9 | Bundle ≤ orçamento de U-F2-15 | medição | **PENDENTE** (orçamento inexistente; números abaixo) | **PENDENTE** |

**Regra de §2.1:** *`m3-svelte` vence se 1–4 passarem **e** o axe (5) não tiver falha estrutural; se 1 falhar mas o patch for pequeno e vendorável (8), considerar o híbrido; se 1, 3 ou 4 falharem **sem saída** → caminho A; tempo estourado → A.*

Aplicação: o 1 do B' **tem saída** (Bun + pin). O 5 do B' tem **falha estrutural** (Tabs). O 3 está pendente nos dois (sem saída no piso). **Caminho A.**

**Playwright WebKit 27.2 (1.64.1):** A **8/8** em 4,4 s (`evidence/e2e-path-a.log`). B' **7/8** em 11,0 s — única falha: Tabs sem `role="tab"` (`evidence/e2e-path-b.log`). A falha antiga do TextField era **artefato do teste** (clique no texto do label com `pointer-events: none`); o teste agora clica no `<input>` e associa `label[for]`. **Não é falha de a11y.**

---

## 1. Vite 8 — A PASSA; B' PASSA (método do plano)

O plano mede **`bun install` limpo + `vite build`**, e aceita pin sustentável do plugin.

### Caminho A — PASSA

- `bun install` em `path-a/`: **146 pacotes, 2,57 s, exit 0.** Vite **8.3.4**. bits-ui **2.19.5**. Sem aviso de peer. `evidence/path-a-bun-install.log`.
- `npm install` (cópia limpa, sem `--legacy-peer-deps`): **151 pacotes, exit 0.** `evidence/path-a-npm-install.log`.
- `vite build`: **exit 0.** `evidence/path-a-vite-build.log`.

### Caminho B' — PASSA

- `bun install` em `path-b/`: **135 pacotes, 3,00 s, exit 0**, com  
  `warn: incorrect peer dependency "vite@8.3.4"`.  
  Peer de `vite-plugin-functions-mixins@0.4.1`: `vite@^7.2.4`. `evidence/path-b-bun-install.log`.
- `vite build` (Bun, com o plugin): **exit 0.** Sem o snippet `--m3-density`: **104** avisos `Unknown function --m3-density` (`evidence/path-b-vite-build.log` e `path-b-vite-build-sem-density-2.log`, este último era o arquivo mal nomeado `path-b-vite-build-after-density.log`). Com o snippet oficial: **0** avisos (`evidence/path-b-vite-build-density.log`).
- Pin sustentável: `overrides["vite-plugin-functions-mixins"].vite = "$vite"` → `npm install` **exit 0** (38 pacotes). `evidence/path-b-npm-overrides.log`.

**Observação (não rebaixa o critério 1):** `npm install` limpo **sem** overrides dá **ERESOLVE, exit 1** (`peer vite@"^7.2.4"` vs `vite@8.3.4`). `evidence/path-b-npm-install.log`. Há `package-lock.json` e `bun.lock` na raiz do Intro; o `CONTRIBUTING.md` manda `bun install`, mas um fluxo npm puro neste app quebraria. Risco de instalador, não falha do critério como o plano o define.

**Nota (os dois caminhos, não discriminante):** `vite dev` com Vite **8.3.4** falhou neste ambiente (`Could not resolve 'node:module'` / `Tsconfig not found` no otimizador Rolldown). Exit 1 nos dois. Logs: `evidence/path-a-vite-dev.log`, `evidence/path-b-vite-dev.log`. `vite build` + `vite preview` funcionaram. Os e2e usaram preview.

---

## 2. SSR / SvelteKit — ambos PASSA

Servidor: `vite preview` após `vite build`.

| | A | B' | Fonte |
|---|---|---|---|
| HTTP | `200 OK` | `200 OK` | `evidence/ssr/path-*-headers.txt` |
| `content-length` do HTML | **5226** | **4547** | mesmo arquivo (`content-length:`); `wc -c` dos HTML gravados coincide |
| Marcador SSR | `data-ssr-marker="u-f0-2-path-a"` | `data-ssr-marker="u-f0-2-path-b"` | `evidence/ssr/path-*.html` |
| “Ação primária”, “Nome”, “Abrir diálogo”, “Mostrar aviso” | sim | sim | HTML + e2e |
| Playwright `javaScriptEnabled: false` | passou | passou | `e2e/ssr-nojs.spec.ts` |
| Hidratação (clique no Button incrementa) | passou | passou | `e2e/harness.spec.ts` |

Os cinco blocos já vêm no HTML inicial. O Dialog do m3-svelte usa `<dialog>` + `showModal()` no cliente (`$effect`); o markup sai no HTML, fechado até hidratar.

---

## 3. WebKit — ambos PENDENTE no piso; Playwright 27.2 acima do piso

- Playwright **1.64.1**, browser **WebKit 27.2** (`playwright-core/browsers.json`, `browserVersion: "27.2"`).
- Caminho A: **8/8**, 4,4 s. `evidence/e2e-path-a.log`.
- Caminho B': **7/8**, 11,0 s. Falha: `Tabs must expose role="tab" (APG)` — `element(s) not found`, timeout 5 s. TextField passou. `evidence/e2e-path-b.log`.

**Este WebKit 27.2 está acima do piso do Tauri.** Ubuntu 22.04 ≈ webkit2gtk **2.36 ≈ Safari 16.0**. O 27.2 **não** prova o critério 3. Nenhum dos dois caminhos rodou em webkit2gtk, WebView2 ou WKWebView. **Critério 3 = PENDENTE** nos dois (não “PASSA” no A, não “PARCIAL” no B').

CSS **no bundle gerado** (`scripts/collect-evidence.mjs` → `evidence/css-features.json`):

| Feature | A (client CSS) | B' (client CSS) | Pacote `m3-svelte@7.2.1` | Piso aproximado (não testado aqui) |
|---|---|---|---|---|
| `linear(` | 0 | **8** | 11 | Safari 17.2+ |
| `oklch(` / `oklch(from` | 0 / 0 | **23 / 23** | 1 / 1 | relative color: Safari 16.4+ |
| `calc(infinity` | 0 | **1** | 1 | `infinity` em `calc`: Safari recente |
| `light-dark(` | 0 | 0 | **380** | — |
| `@starting-style` | 0 | 0 | 2 | Safari 17.5+ |
| `anchor-name` | 0 | 0 | 12 | — |
| `interpolate-size` | 0 | 0 | 5 | — |

O `0` de `light-dark(` / `@starting-style` / `anchor-name` no **bundle do harness** B' não anula o uso no **pacote**: o tema escolhido neste spike não emitiu essas funções. Inferência de risco no B' (CSS Expressive no piso) é qualitativa; **não foi medida em webkit2gtk**. O A controla o CSS do harness (contagens 0), mas Bits UI / UnoCSS **também não rodaram abaixo de Safari 27**. Arquivos grepped no client: A `_app/immutable/assets/0.Dux5alAv.css`; B' `0.KaMZ1A-q.css` + `2.YAmgWhFH.css` (hashes do build **com** snippet de densidade).

**Item manual proposto** — ver §8 abaixo.

---

## 4. Licença — ambos PENDENTE (parecer do Jordy)

O plano exige **leitura do LICENSE + parecer do Jordy** e NOTICE definido. Os textos foram lidos (`evidence/licenses/`). O parecer **não existe**. NOTICE definitivo **não foi escrito**.

| Pacote | Versão | O que o arquivo diz |
|---|---|---|
| bits-ui | 2.19.5 | **MIT** (Copyright 2023 Hunter Johnston) |
| `@material/material-color-utilities` | 0.4.0 | **Apache-2.0** |
| m3-svelte | 7.2.1 | **`Apache-2.0 OR GPL-3.0-only`** (cabeçalho SPDX + textos). GitHub API: `NOASSERTION` / `Other` (`evidence/github.json`) |
| `vite-plugin-functions-mixins` | 0.4.1 | MIT |
| `@ktibow/material-color-utilities-nightly` | 0.4.1772748028000 | Apache-2.0 |
| `@fontsource-variable/roboto-flex` | 5.3.0 | **OFL-1.1** |

Observação (não substitui o parecer): escolher Apache-2.0 no B' é o caminho compatível com o MIT do Intro, se o Jordy concordar. **Critério 4 = PENDENTE.**

---

## 5. a11y — A PASSA (com lacunas); B' FALHA (Tabs)

`@axe-core/playwright` 4.14.0, tags wcag2a/aa + 2.1 + 2.2. JSON: `evidence/axe-path-a.json`, `evidence/axe-path-b.json`.  
**axe rodou só com o Dialog fechado e sem Snackbar visível** (anotado no próprio JSON). Não cobre tema escuro nem `forced-colors`.

### Caminho A — PASSA no que foi testado

| Componente | Testado | Resultado |
|---|---|---|
| Button | clique + hidratação | passou |
| TextField | `label[for]` + clique no **input** + digitação | passou |
| Tabs | `role="tab"` / `aria-selected`; ArrowRight | passou |
| Dialog | abre, Esc fecha, foco volta ao trigger | passou. **Trap (Tab/Shift+Tab) não testado** |
| Snackbar | texto visível; `role="status"` + `aria-live="polite"` no tom ok | passou. Snapshot: `evidence/snackbar-aria-path-a.json` (`hasRoleStatusOrAlert: true`, `hasAriaLive: true`) |

axe: **`violations: []`, `seriousCount: 0`, `incomplete: []`.** Suite WebKit: **8/8**.

Viés (ver §6): na primeira corrida deste spike a aba ativa com `text-primary` sobre o cinza nativo do `<button>` deu contraste 3,57:1; fundo `bg-surface` + `text-on-surface` corrigiu **só no A**. O arquivo axe atual já é o pós-ajuste.

### Caminho B' — FALHA (estrutural: Tabs)

| Componente | Testado | Resultado |
|---|---|---|
| Button | clique + hidratação | passou |
| TextField | `label[for]` + clique no **input** + digitação | **passou** (a falha anterior era artefato do teste) |
| Tabs | espera `[role="tab"]` em 5 s | **FALHA.** Radios + labels; sem `tablist` / `role="tab"` / `aria-selected`. Log: `element(s) not found` |
| Dialog | abre, Esc, foco volta | passou. Trap **não** testado. `<dialog role="alertdialog">` e headline em `<p>` sem `aria-labelledby`: **leitura de código, não asserção** |
| Snackbar | texto visível; snapshot de role/aria-live | texto passou. `evidence/snackbar-aria-path-b.json`: `hasRoleStatusOrAlert: false`, `hasAriaLive: false`. O teste **não** falha o B' por isso (só registra). Timeout padrão 4 s também no tom de erro: leitura de código / **não verificado** no e2e |

axe: **`violations: []`, `seriousCount: 0`**. `incomplete`: contraste do TextField vazio / label sobreposto (2 nós) — axe não eleva a violation.  
**Falha estrutural que derruba o critério 5:** Tabs sem papéis APG. Placar honesto: **7/8**, uma falha real.

O plano já previa Snackbar próprio em qualquer caminho. Tabs do m3-svelte teriam de ser envelopadas ou trocadas para APG.

---

## 6. Tokens e fonte — ambos PASSA

Gerador: `bun spike/u-f0-2/scripts/gen-m3-tokens.mjs` com MCU oficial 0.4.0, `SchemeTonalSpot` + `MaterialDynamicColors`, semente **`#1e4d6b`**. `evidence/gen-tokens.log`.

| | light | dark |
|---|---|---|
| primary | `#276389` | `#96cdf8` |
| surface | `#f7f9ff` | `#101417` |

O `primary` **não** é a semente (esperado).

- A: `--md-sys-color-*`; `--md-ref-typeface-*: 'Roboto Flex Variable', …`.
- B': os mesmos valores como `--m3c-*` + alias `--md-sys-*`. `--m3-font` sobrescrito para Roboto Flex. Snippet `--m3-density` oficial (necessário para o plugin).
- Fonte no client: 6 woff2, **105 052 B** iguais nos dois. O plano pede só latin + latin-ext no U-F2-3 — este harness importou o CSS default do eixo `wght`.

Google Sans Flex (default do m3-svelte): OFL-1.1 no npm; **não bloqueia**. O spike usou Roboto Flex nos dois.

---

## 7. UnoCSS — ambos PASSA

- A: tokens `--md-sys-*`, breakpoints M3 (600/840/1200/1600), atalho `state-layer`. Build emitiu as classes do harness.
- B': `presetUno()` + `m3-svelte/etc/unocss-preset` + o mesmo `state-layer`. Build emitiu `transition` mapeado para `--m3-easing`. Sem conflito que quebrasse o build.

---

## 8. Vendoring / sustentação — ambos PASSA (com notas)

Dados em `evidence/github.json` e `evidence/vendoring.json` (16/10/2026, `scripts/collect-evidence.mjs`).

| | bits-ui | m3-svelte |
|---|---|---|
| ★ | 3612 | 464 |
| `pushed_at` | 2026-10-03T05:57:32Z | 2026-10-04T19:15:24Z |
| issues abertas | 97 | 9 |
| license API | MIT | `NOASSERTION` / Other |
| Top commits | huntabyte **977**; bots + 3 humanos (25/18/14) | **KTibow 819**; dependabot 84; dois humanos 11 |
| Tamanho local (`du -sb`) | **2 033 793 B** | **1 171 738 B** |
| Arquivos | **977** em `dist/` | **146** no package; **54** `.svelte` |

- A: vendorar = copiar `dist` compilado + NOTICE MIT (pesado; não é fonte `.svelte`). **Dá para vendorar** → PASSA.
- B': vendorar = copiar os `.svelte` usados + `styles.css` + NOTICE Apache-2.0. **Dá para vendorar os componentes.** Dependência dura restante: `vite-plugin-functions-mixins` (`@apply --mixin`, `--translucent()`, `--m3-density()`). Sem o plugin o CSS da lib não fecha. **PASSA** no critério “dá para copiar”, com esse risco.

Risco de 1 mantenedor no B': confirmado pelos contributors. O híbrido (visual m3-svelte + Bits só no que faltar) **não é obrigatório** pela regra corrigida: o critério 1 do B' **passa**. Foi estimado e **descartado** — ver § custo.

---

## 9. Bundle — PENDENTE (U-F2-15 sem teto); números medidos

`scripts/measure-bundle.mjs` → `evidence/bundle-path-a.json`, `evidence/bundle-path-b.json`. Cliente `.svelte-kit/output/client`, sem source maps.

| | A | B' |
|---|---|---|
| JS (9 files) | 144 769 B / **50 940 B gzip** | 103 381 B / **40 406 B gzip** |
| CSS | 12 049 B / **3 139 B gzip** (1 file, hash do JSON de bundle `0.D_zJghlx.css`) | 32 836 B / **7 190 B gzip** (2 files: `KaMZ1A-q`, `YAmgWhFH`) |
| **JS+CSS gzip** | **54 079 B** | **47 596 B** |
| Fonte Roboto Flex (6 woff2) | 105 052 B | idem |
| Total client (com fonte) gzip | 160 077 B | 153 606 B |

U-F2-15 (“orçamento de bundle medido”) **ainda não existe como número**. **Critério 9 = PENDENTE** nos dois. Os bytes são informação, não passa/falha.

O CSS do B' medido é o do build **com** o snippet de densidade (hashes iguais aos de `path-b-vite-build-density.log`).

**Piso, não empate:** o JS+CSS do A é de componentes mínimos (sem densidade, sem variantes, sem animação). O A final (8–12 componentes de U-F2-4…18) pesará mais que 54 079 B. A diferença de ~6,5 kB a favor do B' **subestima o A de produção**.

---

## Viés do harness (desenho, não inverte a conclusão)

1. **No A, só Dialog e Tabs vêm do Bits UI.** Button, TextField e Snackbar foram escritos à mão neste spike (`path-a/src/lib/components/{Button,TextField,Snackbar}.svelte`). O B' usa os widgets da biblioteca. Comparar “headless + próprio × pronto” é o ponto do spike, mas o código do A é da mesma mão que redige o relatório.
2. **Contraste afinado só no A** (3,57:1 na aba, primeira corrida; correção `bg-surface` / `text-on-surface`). O B' não teve ajuste equivalente. O axe do B' ficou 0 violations mesmo assim; o `incomplete` de contraste no campo vazio não foi tratado.
3. **`data-testid` existe onde o spike os escreveu.** O teste antigo de Tabs aceitava `[role="tab"]` **ou** `data-testid="tab-one"`. O A tem os dois; o B' não expõe o testid da lib. O teste atual exige só `role="tab"` (APG) — a falha do B' independe do testid.
4. **TextField do B' (6/8 antigo) era artefato:** clique no texto “Nome” com label `pointer-events: none`. Usuário real clica no campo. Teste corrigido; B' passa. **Não entra no critério 5.**
5. **Bundle do A é piso** (ver §9).
6. **Dialog:** o nome antigo do teste dizia “focus trap”; só verifica abrir / Esc / retorno do foco. Trap **não medido** nos dois.

Nenhum desses vieses inverte a falha APG das Tabs do B' nem o default conservador.

---

## Custo em dias [E] — A, B' e híbrido descartado

Fonte: plano M3 v3.5, U-F2-4…18 e a linha “Com `m3-svelte`, U-F2-4…U-F2-18 caem de **22,0 d** para **≈ 13,8 d** (inclui ≈ 2 d de integração) [E]; Stepper, Alert, Picker, tabela semântica e Snackbar seguem próprios.” §2.1: custo inicial do A = **8–12 componentes**.

| Caminho | Dias [E] | O que inclui |
|---|---|---|
| **A** (8–12 componentes próprios + Bits em Dialog/Tabs) | **22,0** | U-F2-4…18 do plano (Button/IconButton/seleção, TextField, Chips, Dialog, Tabs, Progress, Snackbar, Stepper/Alert, Picker, Nav, Card/FAB/Menu/tabela, …) |
| **B'** (`m3-svelte` + próprios que o plano já exige) | **≈ 13,8** | integração ≈ 2 d + Stepper/Alert/Picker/tabela/Snackbar próprios |
| **Híbrido descartado** (visual m3-svelte vendorado + Bits/próprio onde o a11y faltar) | **≈ 15–18** | parte de 13,8 + reescrever Tabs (U-F2-8 = 1,0) + envelopar Dialog/ARIA + pin do plugin; ainda carrega Stepper/Snackbar/Picker. **Não medido em execução** — interpolação entre 13,8 e 22,0 |

O híbrido faria sentido na regra **se o critério 1 falhasse** com patch pequeno e vendorável. Aqui o 1 **passa**. O híbrido foi estimado e **descartado**: custo próximo do A, mantém o plugin CSS, e as Tabs/Snackbar do m3-svelte já falham o contrato de a11y do Intro.

**Estimativa, sem base empírica deste spike** (nada de U-F2-4…18 foi implementado no app). Marcado **[E]** como no plano.

---

## Cobertura não testada — testes obrigatórios futuros

Antes de congelar tokens (U-F2-2) / U-F0-7b. Nenhum destes foi medido neste spike:

| Item | Estado neste spike | Obrigatório daqui para frente |
|---|---|---|
| Tema escuro (`data-theme`) | tokens gerados; harness não alterna; axe só no claro | sim |
| `forced-colors` | não | sim |
| `prefers-reduced-motion` | não (B' anima com `linear()`; A sem animação) | sim |
| Tab / Shift+Tab | não | sim |
| Trap do Dialog | não (só Esc + retorno do foco) | sim |
| Menu | fora do roteiro de 5 componentes | sim, se o ADR cobrir o padrão de menu |
| axe com Dialog **aberto** e Snackbar **visível** | axe só Dialog fechado / Snackbar ausente | sim |
| Home/End nas Tabs; Enter/Space no Button; Esc/ordem no Snackbar | não | sim |
| Leitor de tela | não | declarado fora; não inventado |

Teclado que **foi** exercido: digitação no campo (depois da correção); ArrowRight nas Tabs do A; Esc no Dialog; clique no Button.

---

## Item manual proposto — Tauri / webkit2gtk (Q-F0, pós-ADR)

O Playwright **WebKit 27.2** não substitui o piso. Proposta (QA §5; **≈ 0,5–1,0 d [E]**), depois do ADR e **antes** de congelar tokens / U-F2-2:

1. Empacotar o harness do **caminho A** (e do B' só se o ADR mantiver o híbrido) em **Tauri 2** no **Ubuntu 22.04 (webkit2gtk 2.36)**, no **macOS mais antigo suportado (WKWebView)** e no **Windows (WebView2)**.
2. Roteiro de 12 linhas: tokens nos temas claro **e** escuro; Dialog abre, Esc fecha, Tab/Shift+Tab preso, foco volta; Tabs com setas, Home e End; TextField (clique no label **e** no campo); Snackbar (texto e fechamento); `prefers-reduced-motion` e `forced-colors` onde o SO permite; screenshot de cada tela.
3. Em paralelo: auditoria estática do CSS do bundle (stylelint `no-unsupported-browser-features` com alvo Safari 16.0, ou caniuse) + o `grep` já em `evidence/css-features.json`.
4. Registrar na checklist manual de WebKit/Tauri do plano de QA (23+4 linhas). O ADR cita “verificado em …” ou “não verificado”.

Este spike **não abre issue** (branch sem PR). O item fica documentado aqui para o Q-F0.

---

## O que este spike não cobriu / não inventou

- Runtime Tauri / webkit2gtk / WKWebView / WebView2.
- Parecer jurídico do Jordy e NOTICE definitivo.
- Orçamento numérico U-F2-15, CLS, recorte só-latin da fonte.
- Leitor de tela.
- Tema escuro, `forced-colors`, `reduced-motion`, trap, Menu, axe com Dialog/Snackbar abertos.
- Issue #72 (formatação) — ignorada, como pedido.

---

## Reprodução

```bash
# A
cd spike/u-f0-2/path-a && bun install && bun run build && bun run preview
# B'
cd spike/u-f0-2/path-b && bun install && bun run build && bun run preview
# evidências estáticas (CSS / GitHub / vendoring)
cd spike/u-f0-2 && bun scripts/collect-evidence.mjs
# e2e WebKit (depois do build; usa vite preview)
cd spike/u-f0-2 && bun install && bunx playwright install webkit
SPIKE_PATH=a bunx playwright test
SPIKE_PATH=b bunx playwright test
```
