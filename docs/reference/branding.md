# Branding & marketing — Intro

**Studio rollout: Ink & Signal.** The studio shell, AI setup, Applications, Profile, Templates, and the new-application wizard share local Geist Sans controls and Libre Baskerville headings, a warm light canvas, and a deep blue dark canvas. Intake forms use distinct panel and field surfaces. The same navy rail works in desktop and narrow layouts without changing the underlying Material 3 primitives. The public welcome and document rendering are not restyled by the shell. The historical baseline below remains a reference for uncovered surfaces.

**Previous baseline:** Visual identity **B**, with standard Material 3 and Roboto Flex, was accepted in [ADR 003](../decisions/003-material-3-padrao.md) (U-F0-1). The app uses generated Material 3 tokens and Roboto Flex. Path A library acceptance remains conditional on the Tauri/WebKit verification recorded in the ADR.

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

### Localized pitch example (PT-BR)

> O Intro transforma um perfil em CV e carta sob medida para uma vaga. Você conecta a sua própria IA (API, Ollama ou CLI). Os fatos continuam seus — o modelo não inventa empresas nem números.

---

## AI posture

1. Intro is an **application studio**, not an AI chatbot product.
2. AI runs only after the user configures an [`AiConnection`](./ai-connection.md) and a connection test passes (or they explicitly stay in manual mode).
3. Marketing and UI never promise “research that always works” or “perfect LinkedIn scrape.”
4. Hallucination control is product law: allowlisted profile facts + approved company facts; unknowns surface as `needs_user_input`.

---

## Visual kit (option B, Material 3)

[ADR 003](../decisions/003-material-3-padrao.md) records the decision. Steel blue gives Intro its own color identity. Shape scale (`--md-sys-shape-corner-*`) and pill shortcuts are in `src/app.css` / `uno.config.ts`. Route view-transitions: `onNavigate` + `document.startViewTransition` (shared-axis X; no-op without the API or under reduced motion).

| Element                | Rule                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Metaphor**           | The document desk is the product framing.                                                                                                                     |
| **Canvas**             | Tonal surfaces generated from the seed (`surface`, `surface-container*`), with `--canvas` aliases.                                                            |
| **Ink (primary text)** | Generated `on-surface`, exposed through the `--ink` alias.                                                                                                    |
| **Accent**             | The Material 3 scheme derives `primary` from the `#1e4d6b` seed.                                                                                              |
| **Dark mode**          | Toggle System / Light / Dark (`intro-theme-v1`). Document sheets (`.paper-sheet`) stay light paper for WYSIWYG. Values from the generator after U-F2-2        |
| **Secondary**          | `outline-variant` + tonal containers; cards allowed                                                                                                           |
| **Type — brand**       | UI and landing: Roboto Flex (M3 scale). **Wordmark / favicon tile: open** (ADR 003)                                                                           |
| **Type — UI**          | Roboto Flex, M3 type scale, **no serif** (`@fontsource-variable/roboto-flex`, OFL-1.1, self-host, latin + latin-ext)                                          |
| **Mark**               | Static “opening line / doorway” glyph + wordmark lockup (L1 glyph, L2 horizontal lockup). No Lottie favicon. ADR 003 leaves the glyph and lockup design open. |
| **Atmosphere**         | Optional paper grain / ink wash on the landing only                                                                                                           |
| **Motion**             | Keep `prefers-reduced-motion` and short durations; M3 container/state transitions allowed. No Lottie, GSAP, or WebGL                                          |
| **Controls**           | M3 buttons (filled, tonal, outlined, text, elevated) and M3 shape scale                                                                                       |
| **Errors**             | Error container allowed (`error-container` / `on-error-container`)                                                                                            |

### Hard rules

1. **No purple / indigo AI gradients**, glow orbs, or “powered by AI” hero badges.
2. **No Flux teal reuse** — Intro must not look like a Flux reskin.
3. **Brand-first landing:** first viewport = mark + Intro + one headline + one support + CTA group. No stat strips or feature card walls in the hero.
4. **Cards** — allowed (selectable, list) and FAB where they make sense. The old “cards only with an interaction” rule is revoked (ADR 003).
5. One mark system — do not fork “AI mode” vs “manual mode” logos.

### Token sketch (aliases → M3; see [`m3-tokens.md`](./m3-tokens.md))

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

## Material 3 tokens and CSS rules

The app imports the generated stylesheet and defines aliases in `src/app.css`. See [Material 3 tokens](./m3-tokens.md).

### Generator

Run `bun run gen:m3-tokens` to regenerate `src/lib/theme/m3-tokens.generated.css` and [the contrast report](./m3-contrast.generated.md) together. Use `--contrast` (−1 to 1) with `--stdout` or `--report-stdout` for experiments. The committed contrast level is **0**.

### `outline-variant` (WCAG 1.4.11)

Reserve `outline-variant` for decoration such as dividers. Functional control boundaries and focus rings use `outline`. In the dark theme, `outline` on `surface-variant` measures **2.956:1**, below the 3:1 floor for a functional border.

`src/lib/theme/outline-variant-lint.test.ts` checks each use against a file, element, line, property, and token. The test rejects exceptions whose target is gone or whose file is outside its scan.

### `color-mix` (Safari 16.2 and later)

Use hex custom properties. For a direct property assignment, put a solid fallback immediately before the `color-mix` declaration or use a positive `@supports` guard. See `src/lib/theme/color-mix-fallback.test.ts`. The original compatibility check left WebKitGTK 2.36 unverified.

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

### Studio control polish

The studio header and navigation rail use the same Ink & Signal surface in each
theme. Primary and selected controls have a clear fill; secondary actions are
tonal; Back is quiet. Keyboard focus retains its own high-contrast treatment.
Provider and model rows use full-width hover and a distinct selected state; model
pagination follows the scrollable results. Transient confirmations fade away
after their normal timeout, while errors and current-connection notes remain
visible. The control styling is scoped to the studio and does not change the
document or its exports.
