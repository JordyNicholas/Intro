# Branding & marketing — Intro

**Status:** Identidade visual **B** — Material 3 padrão, Roboto Flex, sem serifa. **Aceito** no [ADR 003](../decisions/003-material-3-padrao.md) (U-F0-1). A `main` ainda serve o kit v1 em código até U-F2-\*. Biblioteca (caminho A): **Proposto** até o gate Tauri/WebKit.

**Honest framing:** Intro is a **desktop-first application studio** for tailored CVs and cover letters. AI is a **bring-your-own engine**, not the product name and not the hero claim.

Companion: [`ai-connection.md`](./ai-connection.md) · [`m3-tokens.md`](./m3-tokens.md) · [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md) · [`../design/STACK.md`](../design/STACK.md) · [`ux-conventions.md`](./ux-conventions.md) · [ADR 003](../decisions/003-material-3-padrao.md)

---

## Decision (adopted)

| Option                                     | Status                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| **A. Lightweight landing + in-app studio** | **Adopted** — brand-first `/` (or `/welcome`) → AI setup → core workflow |
| B. Full marketing site / CMS               | Reject for v1                                                            |
| C. AI-first positioning (“IntroGPT”)       | **Rejected** — see [AI posture](#ai-posture)                             |

Channel default: demos and open-source distribution; EN first with PT support in product copy where letter/CV language already exists.

---

## Market & narrative

|                           |                                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Name**                  | **Intro** — product and shorthand. Never “Intro AI”, “IntroGPT”, or AI-first lockups.                                 |
| **One-line**              | Turn one profile into role-fit introductions — CV and cover letter, on your terms.                                    |
| **ICP (v1)**              | Individual job seekers who already have a CV/LinkedIn export and want tailored applications without inventing claims. |
| **ICP (later)**           | Recruiters / agencies who need house templates (blank + uploaded models) and repeatable application packs.            |
| **Jobs**                  | Import a profile → pick a model → target a job → generate CV and/or letter → edit → export DOCX/PDF.                  |
| **Substitutes**           | ChatGPT paste-ups; generic CV builders that invent metrics; separate tools for letter vs CV with no shared profile.   |
| **Proof points (honest)** | User-owned facts; BYO AI connection; editable drafts before export; optional outputs (CV, letter, or both).           |

### WhatsApp / short pitch (EN)

> Intro turns one profile into a tailored CV and cover letter for a specific job. You bring your own AI (API, Ollama, or CLI). Facts stay yours — the model doesn’t invent employers or numbers.

### Pitch (PT-BR)

> O Intro transforma um perfil em CV e carta sob medida para uma vaga. Você conecta a sua própria IA (API, Ollama ou CLI). Os fatos continuam seus — o modelo não inventa empresas nem números.

---

## AI posture

1. Intro is an **application studio**, not an AI chatbot product.
2. AI runs only after the user configures an [`AiConnection`](./ai-connection.md) and a connection test passes (or they explicitly stay in manual mode).
3. Marketing and UI never promise “research that always works” or “perfect LinkedIn scrape.”
4. Hallucination control is product law: allowlisted profile facts + approved company facts; unknowns surface as `needs_user_input`.

---

## Visual kit (opção B — Material 3)

Fonte: [ADR 003](../decisions/003-material-3-padrao.md). Distinto do teal do Flux e do roxo “AI SaaS”. Shape scale (`--md-sys-shape-corner-*`) and pill shortcuts are in `src/app.css` / `uno.config.ts`. Route view-transitions: `onNavigate` + `document.startViewTransition` (shared-axis X; no-op without the API or under reduced motion).

| Element                | Rule                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Metaphor**           | Narrativa de produto (mesa de documentos), não regra visual                                                                                            |
| **Canvas**             | Superfícies tonais geradas da semente (`surface`, `surface-container*`). Aliases `--canvas` na transição                                               |
| **Ink (primary text)** | `on-surface` (gerador). Alias `--ink` na transição                                                                                                     |
| **Accent**             | Semente do esquema M3: `#1e4d6b` no claro (o `primary` gerado **não** é o hex da semente)                                                              |
| **Dark mode**          | Toggle System / Light / Dark (`intro-theme-v1`). Document sheets (`.paper-sheet`) stay light paper for WYSIWYG. Values from the generator after U-F2-2 |
| **Secondary**          | `outline-variant` + tonal containers; cards allowed                                                                                                    |
| **Type — brand**       | UI and landing: Roboto Flex (M3 scale). **Wordmark / favicon tile: open** (ADR 003)                                                                    |
| **Type — UI**          | Roboto Flex, M3 type scale, **no serif** (`@fontsource-variable/roboto-flex`, OFL-1.1, self-host, latin + latin-ext)                                   |
| **Mark**               | Static “opening line / doorway” glyph + wordmark lockup (L1 glyph, L2 horizontal lockup). No Lottie favicon. Glifo/lockup: em aberto no ADR            |
| **Atmosphere**         | Optional paper grain / ink wash on the landing only                                                                                                    |
| **Motion**             | Keep `prefers-reduced-motion` and short durations; M3 container/state transitions allowed. No Lottie, GSAP, or WebGL                                   |
| **Controls**           | M3 buttons (filled, tonal, outlined, text, elevated) and M3 shape scale                                                                                |
| **Errors**             | Error container allowed (`error-container` / `on-error-container`)                                                                                     |

### Hard rules

1. **No purple / indigo AI gradients**, glow orbs, or “powered by AI” hero badges.
2. **No Flux teal reuse** — Intro must not look like a Flux reskin.
3. **Brand-first landing:** first viewport = mark + Intro + one headline + one support + CTA group. No stat strips or feature card walls in the hero.
4. **Cards** — allowed (selectable, list) and FAB where they make sense. The old “cards only with an interaction” rule is revoked (ADR 003).
5. One mark system — do not fork “AI mode” vs “manual mode” logos.

### Token sketch (aliases → M3; mapa em [`m3-tokens.md`](./m3-tokens.md))

```text
--canvas        → --md-sys-color-surface
--canvas-muted  → --md-sys-color-surface-container-low
--surface       → --md-sys-color-surface-container
--ink           → --md-sys-color-on-surface
--ink-muted     → --md-sys-color-on-surface-variant
--accent        → --md-sys-color-primary
--accent-soft   → --md-sys-color-primary-container
--on-accent     → --md-sys-color-on-primary
--rule          → --md-sys-color-outline
--danger        → --md-sys-color-error
--danger-wash   → --md-sys-color-error-container
--caution       → --intro-caution (tertiary)
--caution-wash  → --intro-caution-container
--ok-wash       → --md-sys-color-secondary-container
```

Dark (`html[data-theme="dark"]`): night scheme from the generator. `.paper-sheet` re-applies `--intro-paper-*` for CV/letter surfaces.

**Direction:** Material 3 default (option B). Seed keeps steel/ink blue so hard rule 1 still holds. Map and lint: [`m3-tokens.md`](./m3-tokens.md).

---

## Tokens M3 e regras de CSS

Detalhe e locks: [`m3-tokens.md`](./m3-tokens.md). O CSS gerado é importado; aliases em `src/app.css`.

### Gerador

`bun run gen:m3-tokens` escreve `src/lib/theme/m3-tokens.generated.css` e [`m3-contrast.generated.md`](./m3-contrast.generated.md). **Não editar à mão** — regenerar o par. `--contrast` (−1…1) só com `--stdout` ou `--report-stdout`; o artefato commitado fica em contraste **0**.

### `outline-variant` (WCAG 1.4.11)

Só decorativo (divisores). Borda funcional (input, botão, chip, foco) usa `outline`. Exceção medida no escuro: `outline` / `surface-variant` = **2,956:1** (piso 3:1) — não usar `outline` como borda funcional sobre `surface-variant` no escuro.

Lint: `src/lib/theme/outline-variant-lint.test.ts`. Allowlist **por ocorrência** (arquivo + elemento + linha + propriedade + token). Exceção órfã (alvo sumiu, arquivo fora do scan) **falha**.

### `color-mix` (Safari ≥ 16.2)

Custom property: só hex (a cascata não vale). Propriedade direta: fallback sólido **imediatamente antes**, ou `@supports` que testa `color-mix` (não `@supports not`). Teste: `src/lib/theme/color-mix-fallback.test.ts`. WebKitGTK 2.36: não verificado.

---

## Logotype (L1 + L2)

| Unit             | Treatment                                     | Primary uses                                                |
| ---------------- | --------------------------------------------- | ----------------------------------------------------------- |
| **Glyph (flat)** | Accent `currentColor`, no tile                | Shell, mobile header                                        |
| **Tile**         | Accent rounded square + light glyph           | Favicon / app icons (radius ≈ 20–25% of side, not a circle) |
| **Wordmark**     | **Open** (serif SVG vs Roboto Flex — ADR 003) | Beside glyph; landing hero oversized                        |
| **Lockup**       | Glyph left + wordmark right                   | Default nav / setup headers                                 |

Clear space ≥ ⅛ mark width. Min glyph 16 CSS px. Assets live under `static/brand/` (or framework equivalent) once designed.

---

## UX spine (product)

```text
Landing → AI setup wizard → connection test → Core studio
```

| Surface           | Role                                                            |
| ----------------- | --------------------------------------------------------------- |
| **Landing**       | Brand + one-line + how-it-works (`#how`) + CTA to configure AI  |
| **AI setup**      | Canonical wizard — see [`ai-connection.md`](./ai-connection.md) |
| **Studio**        | Desktop-first shell; responsive mobile islands (Flux lesson)    |
| **Settings → AI** | Re-run wizard / change connection without wiping Profile        |

### Landing first viewport

- Intro mark + wordmark (hero-level)
- One headline (must not overpower the brand)
- One supporting sentence
- CTA group: **Configure AI** (primary), **See how it works** → `#how` (secondary)

Below the fold `#how`: Import → Template → Job → Edit & export. Short honest line on BYO AI.

### Shell (responsive)

| Breakpoint          | Chrome                                                                                |
| ------------------- | ------------------------------------------------------------------------------------- |
| **Desktop (`md+`)** | Left rail (Applications, Profile, Templates, Settings) + editor + optional preview    |
| **Mobile**          | Top lockup + floating/island nav; single-column wizards; preview as full-screen sheet |

Tap targets ≥ 44px on mobile. Document editing is possible on phone; **review + export** are the mobile priority.

---

## Sales / leave-behinds (later)

| Surface                 | v1                                    |
| ----------------------- | ------------------------------------- |
| Brand + narrative       | This doc                              |
| Public landing          | First UI epic                         |
| Founder one-pager       | Optional after landing ships          |
| Partner / recruiter kit | After blank + uploaded templates ship |

---

## Non-goals

- Positioning Intro as a generic chatbot or “AI career coach”
- Paid acquisition / SEO programs in the identity track
- Cloning Flux’s teal-on-paper kit
- Editable PDF as the primary edit surface (edit in-app → export DOCX/PDF)
