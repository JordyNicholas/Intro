# Branding & marketing — Intro

**Status:** Em revisão — as regras abaixo ainda descrevem a identidade v1 em vigor na `main`; **não** foram reescritas neste PR.  
**Proposta:** [ADR 003 — Adotar Material 3 padrão como sistema de design do Intro](../decisions/003-material-3-padrao.md) (U-F0-1). Visual M3 + tipografia da UI + semente: **Aceito no merge**. Biblioteca: Caminho A escolhido pelo Jordy (16/10/2026 ~16:51 PT); status **Proposto** até o gate Tauri/WebKit.

**Honest framing:** Intro is a **desktop-first application studio** for tailored CVs and cover letters. AI is a **bring-your-own engine**, not the product name and not the hero claim.

Companion: [`ai-connection.md`](./ai-connection.md) · [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md) · [`../design/STACK.md`](../design/STACK.md) · [`ux-conventions.md`](./ux-conventions.md)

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

## Visual kit (v1)

Distinct from Flux teal-on-paper and from purple “AI SaaS” chrome.

| Element                | Rule                                                                                                                                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Metaphor**           | Document desk — ink, paper, first line of a letter                                                                                                                                                                          |
| **Canvas**             | Warm paper / vellum (`--canvas`) with a cool ink wash — not flat white, not cream-terracotta cliché                                                                                                                         |
| **Ink (primary text)** | Deep slate / near-black (`--ink`)                                                                                                                                                                                           |
| **Accent**             | Steel-blue / ink-blue (`--accent`, e.g. `#1e4d6b` light) — restrained, print-adjacent                                                                                                                                       |
| **Dark mode**          | Same desk metaphor at night: slate canvas (`data-theme="dark"`), lighter steel accent, warm paper ink. Preference: System / Light / Dark (`intro-theme-v1`). Document sheets (`.paper-sheet`) stay light paper for WYSIWYG. |
| **Secondary**          | Soft rule lines / hairline borders (`--rule`) for letter geometry, not card grids                                                                                                                                           |
| **Type — brand**       | Expressive display serif for the wordmark and landing hero (e.g. Newsreader)                                                                                                                                                |
| **Type — UI**          | Same serif family for body, controls, and buttons — one letter-desk voice. Avoid Inter / Roboto / Arial.                                                                                                                    |
| **Mark**               | Static “opening line / doorway” glyph + wordmark lockup (L1 glyph, L2 horizontal lockup). No Lottie favicon.                                                                                                                |
| **Atmosphere**         | Subtle paper grain or soft radial ink wash; full-bleed only on marketing hero if imagery is used                                                                                                                            |
| **Motion**             | Landing hero fades in 200ms (opacity only). Working screens stay still. A change fades on the element that changed. Respect `prefers-reduced-motion`. No Lottie, GSAP, or WebGL.                                            |
| **Controls**           | Editorial: primary = solid ink/accent rectangle (sharp corners); secondary = underline rule, not bordered pill                                                                                                              |
| **Errors**             | Quiet status notes (left hairline + short label). Never solid filled danger bars; no invisible text on `--danger`                                                                                                           |

### Hard rules

1. **No purple / indigo AI gradients**, glow orbs, or “powered by AI” hero badges.
2. **No Flux teal reuse** — Intro must not look like a Flux reskin.
3. **Brand-first landing:** first viewport = mark + Intro + one headline + one support + CTA group. No stat strips or feature card walls in the hero.
4. **Cards sparingly** — default no cards; cards only when they contain a user interaction (e.g. provider picker).
5. One mark system — do not fork “AI mode” vs “manual mode” logos.

### Token sketch (implement in theme CSS)

```text
--canvas:        warm paper
--canvas-muted:  slightly deeper paper
--ink:           deep slate
--ink-muted:     secondary text
--accent:        steel / ink blue
--accent-soft:   washed accent for focus rings
--on-accent:     text on filled accent controls
--rule:          hairline border
--danger:        ink for failure labels
--danger-wash:   soft mix for status notes (not solid bars)
--caution:       warm ink for a caution (not a traffic-light amber)
--caution-wash:  soft mix for caution notes and notices
```

Dark (`html[data-theme="dark"]`): slate night desk + lighter accent; `--on-accent` flips for contrast. `.paper-sheet` re-applies light paper tokens for CV/letter surfaces.

**Direction:** minimalist ink-on-vellum over ornate decoration. Atmosphere from paper + type + hairlines — not illustration chrome.

---

## Logotype (L1 + L2)

| Unit             | Treatment                           | Primary uses                                                |
| ---------------- | ----------------------------------- | ----------------------------------------------------------- |
| **Glyph (flat)** | Accent `currentColor`, no tile      | Shell, mobile header                                        |
| **Tile**         | Accent rounded square + light glyph | Favicon / app icons (radius ≈ 20–25% of side, not a circle) |
| **Wordmark**     | Display serif, tracking tight       | Beside glyph; landing hero oversized                        |
| **Lockup**       | Glyph left + wordmark right         | Default nav / setup headers                                 |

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
