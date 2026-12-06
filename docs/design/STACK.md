# Stack — Intro

**Status:** Locked for the product rebuild (implementation progress in [`../ROADMAP.md`](../ROADMAP.md))  
**Principle:** Deliberately different from Flux (Next/Fastify/Prisma), TokenForge (Vite React + CLI enrichers as the product), Keynest (Angular/Spring), Specwright (FastAPI agent study), and Lume (Expo/Hono). Patterns we **do** reuse: ports & adapters, prompt modules, structured JSON + validators.

Companion: [`SOLUTION_DESIGN.md`](./SOLUTION_DESIGN.md) · [`../ROADMAP.md`](../ROADMAP.md) · [`../reference/branding.md`](../reference/branding.md)

---

## Locked choices

| Layer                 | Choice                                                   | Notes                                                                                                                         |
| --------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Product shape**     | Desktop-first, responsive web UI                         | Tauri 2 (`tauri:dev` / `tauri:build`) + `INTRO_DESKTOP`; browser = API/Ollama/Manual                                          |
| **App framework**     | **SvelteKit**                                            | Full-stack UI + local routes; not Next/React                                                                                  |
| **Language**          | TypeScript                                               | Shared domain types                                                                                                           |
| **Runtime (dev/app)** | **Bun**                                                  | Install/run/test; Node-compatible fallback OK if needed                                                                       |
| **UI styling**        | CSS variables + **UnoCSS**                               | Tokens from branding doc / `src/app.css`                                                                                      |
| **Fonts**             | Roboto Flex (UI, M3 type scale); Times on `.paper-sheet` | Self-hosted `@fontsource-variable/roboto-flex`; documents stay serif paper                                                    |
| **Validation**        | **Valibot**                                              | Not Zod                                                                                                                       |
| **DB**                | **Drizzle** + **libSQL / Turso**                         | Opt-in `INTRO_DATABASE_URL`; dual-write + pull-on-empty; browser localStorage + session/keychain                              |
| **Editor**            | **TipTap**                                               | Shared editor for CV + letter HTML                                                                                            |
| **AI port**           | `LlmProvider.completeJson`                               | Wired: noop, gemini, openai, openrouter, ollama, cli (desktop)                                                                |
| **Default AI (dev)**  | Gemini BYOK + noop tests                                 | No Anthropic requirement                                                                                                      |
| **Docs in**           | PDF/DOCX parsers at the edge                             | **`unpdf`** (PDF) + **`mammoth`** (DOCX); URL fetch best-effort                                                               |
| **Docs out**          | DOCX + PDF adapters                                      | DOCX + **pdf-lib** in Times; PDF and print use the draft layout (A4 or US Letter). TipTap stays the on-page editor            |
| **Fetch**             | Server/desktop HTTP                                      | Job URL + company site; paste fallbacks                                                                                       |
| **Test**              | Vitest + **Playwright**                                  | Unit (node) + component (Chromium browser mode) + E2E; axe on components and listed routes — [`../testing.md`](../testing.md) |
| **E2E**               | Playwright                                               | Landing + Manual AI → studio + route axe                                                                                      |

---

## Planned AI engineering adapters (not shipped)

[Approved sequence and adoption gates](../plan/AI_ENGINEERING_PLAN.md): Docling as the first candidate for a local reader, with `unpdf`/Mammoth and paste retained for recovery; multilingual E5-small through a local runtime candidate; and exact search in a device-local libSQL cache if the packaged build supports it. Do not reuse the optional remote database mirror for embeddings. Keep Vitest and Playwright for release checks; DeepEval is advisory and eval-only. LangChain is not needed for the app's workflow and would require a specific integration benefit.

## Explicitly rejected (for this product)

| Reject                                | Why                                            |
| ------------------------------------- | ---------------------------------------------- |
| Next.js + React + shadcn continuation | Current Intro MVP stack; rebuild target is new |
| Fastify + Prisma + Postgres           | Flux                                           |
| LangGraph / CrewAI as core            | Specwright lane                                |
| Vercel AI SDK as the only path        | Keep vendor-agnostic `LlmProvider`             |
| Cursor Cloud Agents as inference API  | Agent API ≠ chat completions                   |
| Editable PDF as source of truth       | DOCX/PDF are exports                           |

---

## Desktop vs browser capability matrix

| Capability              | Desktop shell | Browser-only                        |
| ----------------------- | ------------- | ----------------------------------- |
| API BYOK                | yes           | yes (key in vault / session)        |
| Ollama localhost        | yes           | only if user exposes endpoint (dev) |
| Provider CLI            | yes           | **no**                              |
| Local SQLite file       | yes           | memory / remote Turso               |
| File drag-drop PDF/DOCX | yes           | yes                                 |

Marketing and responsive layout work in both; **CLI kind** is desktop-gated in the AI wizard.

---

## Migration note

SvelteKit is the app at the repo root. The former Next.js letter desk is archived under `legacy/letter-studio/` (sample data only). Do not mix Next/React into the product app runtime.

---

## UI layer

The visual direction is recorded in [ADR 003 — Adopt standard Material 3](../decisions/003-material-3-padrao.md) (U-F0-1). U-F2-2 connects the generated `--md-sys-color-*` roles through aliases in `src/app.css` and uses Roboto Flex in the interface. The `--intro-paper-*` roles are fixed hex values for `.paper-sheet`. See [Material 3 tokens](../reference/m3-tokens.md). The new application wizard uses Material 3 Button, Field, and Dialog components with [bits-ui](https://www.bits-ui.com/) pinned at **2.19.5**. Path A uses headless Dialog, Label, and Button primitives and an Intro Field. The wizard SSR entry (`app/applications/new/_page.svelte.js`) measured **113.11 kB / 25.65 kB gzip** with Bits UI. Other `+page` SSR entries measured 2–15 kB gzip. The Roboto Flex OFL-1.1 notice is in `NOTICE` and `third_party/roboto-flex/OFL.txt`.

---

## Versioning

Stack changes require an ADR under `docs/decisions/` and an update to this file in the same PR. See `001-desktop-tauri.md`, `002-drizzle-libsql.md` and `003-material-3-padrao.md` (the visual decision was accepted at merge, and formal library acceptance was conditional on the Tauri verification).
