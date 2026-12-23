# Intro

**Bilingual CV and cover-letter studio for job seekers who want role-fit applications without invented claims.**

One profile · job-targeted CV and letter · bring-your-own AI · desktop-first SvelteKit + Tauri

[![CI](https://github.com/JordyNicholas/Intro/actions/workflows/ci.yml/badge.svg)](https://github.com/JordyNicholas/Intro/actions/workflows/ci.yml)
[![Bun](https://img.shields.io/badge/runtime-Bun-f9f1e1?logo=bun&logoColor=black)](https://bun.sh)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## Overview

Intro is an open-source, desktop-first application studio (the browser loop works too). Import a profile, pick a CV and/or letter model, target a job, generate a draft, edit in place, and export DOCX or PDF. English and Brazilian Portuguese are first-class: each language has its own profile, and an application uses one language for briefing, CV, letter, and revise.

Intro does not sell model access. You bring Gemini, OpenAI, or OpenRouter with your own key, a local Ollama daemon, a desktop provider CLI (Cursor, Gemini CLI, or Claude Code), or **Manual only**. Explicitly selected Manual still builds deterministic comparison drafts without an LLM; missing or rejected AI generation does not replace an existing draft. Facts stay yours: profile evidence plus **approved** company claims are the allowlist; job-post wording is vocabulary for overlap, not a license to invent employers or metrics. You review proposed employer facts before generate runs.

This is not a hosted SaaS, not a chatbot, and not a pixel-perfect clone of arbitrary CV PDFs. LinkedIn URL scrape is best-effort; paste and PDF/DOCX remain the reliable intake paths. Package version is `0.0.1` (`package.json` / Tauri); there are no GitHub Releases yet. First-release quality acceptance is still open — [docs/ROADMAP.md](docs/ROADMAP.md).

## System design

Ports and adapters ([docs/design/SOLUTION_DESIGN.md](docs/design/SOLUTION_DESIGN.md)): domain modules under `src/lib/` (`profile`, `job`, `cv`, `letter`, `fit`, `ai`) do not import SvelteKit, TipTap, vendor SDKs, or HTML parsers. Adapters live at the edge. The `LlmProvider` port is `completeJson`; `resolveProvider` in `src/lib/ai/registry.ts` wires noop (tests), Gemini, OpenAI, OpenRouter, Ollama, and desktop CLI. Prompts are one module per pipeline step in `src/lib/ai/prompts/`. Export is code-owned (`docx` + `pdf-lib`), not model-owned.

Studio routes can be opened without a configured connection. New AI tailoring and revisions require a working provider; Manual comparison is an explicit choice. Browser stores (localStorage for private application/profile state, sessionStorage for API keys) are the default. `INTRO_DATABASE_URL` opts into a Drizzle/libSQL mirror of private non-secret records — API keys never go in the mirror ([ADR 002](docs/decisions/002-drizzle-libsql.md)). Desktop (`INTRO_DESKTOP=1` or Tauri) unlocks CLI adapters and OS keychain ([ADR 001](docs/decisions/001-desktop-tauri.md)).

```mermaid
flowchart TB
  subgraph surfaces [Surfaces]
    WEB[Browser]
    DESK[Tauri 2 desktop]
  end

  subgraph studio [SvelteKit studio]
    LAND["Landing /"]
    AI["AI wizard /setup/ai"]
    PROF["Profile /app/profile"]
    TPL["Templates /app/templates"]
    WIZ["Application wizard"]
    DOC["Document desk"]
  end

  subgraph pipeline [Application pipeline]
    INGEST[PDF DOCX URL or paste]
    JOB[Job URL or paste]
    FACTS[Company facts proposed then approved]
    FIT[Deterministic fit map]
    GEN[Generate CV and or letter]
    EDIT[TipTap edit]
    OUT[Export DOCX PDF print]
  end

  subgraph ports [Ports]
    LLM[LlmProvider]
    PARSE[DocParser]
    FETCH[JobFetch and CompanyFetch]
    EXP[DocExport]
    VAULT[AiVault]
    STORE[Profile and application store]
  end

  WEB --> LAND
  DESK --> LAND
  LAND --> AI
  AI --> PROF
  PROF --> TPL
  TPL --> WIZ
  WIZ --> DOC
  PROF --> INGEST
  WIZ --> JOB
  WIZ --> FACTS
  DOC --> FIT
  DOC --> GEN
  GEN --> EDIT
  EDIT --> OUT
  GEN --> LLM
  INGEST --> PARSE
  JOB --> FETCH
  FACTS --> FETCH
  OUT --> EXP
  AI --> VAULT
  PROF --> STORE
  DOC --> STORE
```

**Design choices in this cut:**

- **BYO inference.** Intro ships no model. CLI kind is desktop-only; a plain browser tab returns `external_blocked`.
- **User gate before generate.** Company facts start as `proposed`; generation uses `approved` only. Fit map is a pure, profile-only overlay — no LLM, payload never stored.
- **Grounding in code.** Tailor steps consume profile allowlist + approved facts + JobSpec vocabulary; post-validators drop ungrounded claims rather than trusting the model.
- **Manual is a real path.** Deterministic `buildCv` / letter builders run when Manual is deliberately selected. Unavailable or rejected AI generation does not return replacement document HTML.
- **Optional durability.** Unset `INTRO_DATABASE_URL` → `/api/sync` returns 503. Desktop dev sets `file:./data/intro.db` via `bun run desktop:dev`.

## Tech stack

Verified from [`package.json`](package.json), [`svelte.config.js`](svelte.config.js), [`src-tauri/Cargo.toml`](src-tauri/Cargo.toml), and the adapters in `src/lib/`.

| Layer       | Technology                                                                                                                                                                                                                                     |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime     | [Bun](https://bun.sh) (CI pins **1.4.3**), TypeScript, Vite 8                                                                                                                                                                                  |
| App         | [SvelteKit](https://svelte.dev/docs/kit) 2 + Svelte 5 runes; `adapter-auto` in the browser loop, `@sveltejs/adapter-node` when `INTRO_DESKTOP_BUILD=1`                                                                                         |
| UI          | CSS variables + [UnoCSS](https://unocss.dev/); generated Material 3 tokens; [bits-ui](https://www.bits-ui.com/) **2.19.5**; Roboto Flex on landing/M3; Ink & Signal studio shell (local Geist + Libre Baskerville); `.paper-sheet` stays Times |
| Editor      | TipTap (`@tiptap/starter-kit`) on `Application.cvHtml` / `letterHtml`                                                                                                                                                                          |
| Validation  | Valibot                                                                                                                                                                                                                                        |
| AI port     | `LlmProvider.completeJson` — Gemini, OpenAI, OpenRouter, Ollama, CLI (`gemini-cli` / `cursor-cli` / `claude-code`), `noop` for tests                                                                                                           |
| Docs in     | **unpdf** (PDF) + **mammoth** (DOCX); URL fetch is best-effort                                                                                                                                                                                 |
| Docs out    | **docx** + **pdf-lib** (Times-Roman); browser print remains a preview fallback                                                                                                                                                                 |
| Persistence | Browser localStorage + session vault; optional **Drizzle** + **libSQL/Turso** when `INTRO_DATABASE_URL` is set                                                                                                                                 |
| Desktop     | Tauri 2 (`src-tauri/`), `keyring` crate (Windows Credential Manager, macOS Keychain, Linux Secret Service)                                                                                                                                     |
| Quality     | Vitest 4 (node + Chromium component project) + Playwright **1.63.0** e2e and route axe                                                                                                                                                         |

Rejected for this product (see [docs/design/STACK.md](docs/design/STACK.md)): Next.js/React in the product app, Fastify/Prisma, Vercel AI SDK as the only path. Legacy Next.js letter desk lives under [`legacy/letter-studio/`](legacy/letter-studio/) (sample data only).

## Highlights

- **One profile, many applications.** Import PDF/DOCX (including LinkedIn “Save to PDF”), paste, or best-effort URL. Optional LLM normalize leaves parsed name, email, phone, work, and education unchanged.
- **BYO AI, or none.** Wizard kinds are API / Local / CLI / Manual. Confirm stays locked until `POST /api/ai/test` passes, except Manual.
- **Shared facts, branched outputs.** An application can emit a CV, a cover letter, a deterministic fit map, or a combination. Empty `outputs` is allowed only when fit is enabled.
- **Edit then export.** TipTap on the desk; **Clarify** / **Shorten** preview a selected passage and apply only after confirmation. Downloads are DOCX, PDF, or print.
- **Desktop extras.** Tauri unlocks CLI providers and OS keychain. Default installers ship the adapter-node studio and download Bun on first launch; `bun run tauri:build:embedded` vendors the sidecar.
- **Bilingual studio.** Header **Lang** is `en` \| `pt`. Profiles are language-separated; mixed-language imports do not write either profile until you confirm.

## Quick start

**Requirements:** [Bun](https://bun.sh) and Git. Desktop shell (optional): Rust toolchain + platform WebView deps — [src-tauri/README.md](src-tauri/README.md).

```bash
git clone https://github.com/JordyNicholas/Intro.git
cd Intro
bun install
bun run dev
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317) (`vite dev --host 127.0.0.1 --port 4317 --strictPort`).

No API key is required for a first pass:

1. Landing → **Manual comparison** (or `/setup/ai` → **Manual only**) → Enter studio for the deterministic baseline. Use **Open studio** to review saved work without selecting a provider.
2. **Profile** → **Load John Doe sample** (synthetic fixture — replace before a real application).
3. **Templates** → pick a curated CV / letter model (preview is John Doe structure, not your data).
4. **Applications** → New → paste a short job post → review facts → **Generate** → edit → export DOCX or PDF.

```text
Landing → Configure AI → Profile → Templates → Application → Generate → Edit → Export
```

Full walkthrough: [docs/HOWTO.md](docs/HOWTO.md).

## Usage

### Browser

```bash
bun run dev
```

API keys live in `sessionStorage` for the tab. Public connection metadata is in `localStorage`. CLI kind is unavailable (`external_blocked`).

### Desktop (CLI + keychain)

```bash
bun run tauri:dev
```

Or set desktop flags without the Rust shell (also enables `file:./data/intro.db`):

```bash
bun run desktop:dev
```

Packaged installers: [docs/reference/desktop-packaging.md](docs/reference/desktop-packaging.md). Slim `tauri:build` downloads Bun on first launch; `tauri:build:embedded` vendors it.

| Capability                            | Desktop shell                                     | Browser                              |
| ------------------------------------- | ------------------------------------------------- | ------------------------------------ |
| API BYOK (Gemini, OpenAI, OpenRouter) | yes                                               | yes (session vault)                  |
| Ollama                                | yes                                               | if the studio can reach the endpoint |
| Provider CLI                          | yes                                               | no                                   |
| OS keychain                           | yes, when the native store acknowledges the write | no                                   |
| Local SQLite file                     | yes (`INTRO_DATABASE_URL`)                        | memory / remote Turso URL            |
| File drag-drop PDF/DOCX               | yes                                               | yes                                  |

### AI wizard (`/setup/ai`)

| Kind       | Provider ids in code                                                      | Notes                                                                                               |
| ---------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **API**    | `gemini`, `openai`, `openrouter`                                          | Key + model; optional `baseUrl`                                                                     |
| **Local**  | `ollama`                                                                  | Default endpoint `http://127.0.0.1:11434`; wizard lists `/api/tags` via `GET /api/ai/ollama-models` |
| **CLI**    | `gemini-cli` (`gemini`), `cursor-cli` (`agent`), `claude-code` (`claude`) | Desktop only. Cursor can refresh models with `agent --list-models`                                  |
| **Manual** | —                                                                         | Deterministic generate; no `completeJson`                                                           |

Operator detail: [docs/howto/03-configure-ai.md](docs/howto/03-configure-ai.md) · [CLI providers](docs/howto/cli-providers.md) · [ai-connection](docs/reference/ai-connection.md).

### Studio flow

Day-to-day path is documented in [docs/howto/04-use-the-app.md](docs/howto/04-use-the-app.md):

- **Profile** — PDF/DOCX (8 MiB / 20 PDF pages), LinkedIn Save-to-PDF parser, URL, or paste. Intake limits: [document-intake](docs/reference/document-intake.md).
- **Templates** — curated models, blank section order, or upload a CV to infer schema (`POST /api/templates/infer-from-file`). Contracts: [`templates/SCHEMA.md`](templates/SCHEMA.md).
- **Application** — job URL or paste; optional company research ladder; approve/reject facts; choose CV, letter, fit map, or a mix; one application language (`en` \| `pt`).
- **Fit map** — `buildFitMap` in `src/lib/fit/fit-map.ts` is deterministic and profile-only. [fit-map.md](docs/reference/fit-map.md).
- **Generate / edit / export** — regenerate asks before replacing a draft ([UX conventions](docs/reference/ux-conventions.md)). Paper size follows the saved model (A4 or US Letter), not the editor HTML.

## Configuration

Optional variables from [`.env.example`](.env.example). None are required for `bun run dev` + Manual.

| Variable                    | Required | Role                                                                                                       |
| --------------------------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| `INTRO_DATABASE_URL`        | no       | libSQL URL (`file:./data/intro.db` or Turso). Unset → localStorage only; `/api/sync` is 503                |
| `INTRO_DATABASE_AUTH_TOKEN` | no       | Token for remote libSQL/Turso                                                                              |
| `INTRO_DESKTOP`             | no       | `1` unlocks CLI routes, desktop capability flags, and keychain `secretRef`. `desktop:dev` / Tauri set this |
| `INTRO_PHOTON_URL`          | no       | Photon instance for Profile location suggestions. No default; unset disables the search                    |

`INTRO_DESKTOP_BUILD=1` is a **build** flag (`bun run build:desktop`), not a runtime `.env` key. Eval-only variables (`INTRO_DOCLING_*`, `INTRO_E5_*`, `INTRO_WRITING_LOCAL_MODEL`, …) belong to held-out scripts in [docs/testing.md](docs/testing.md) and `docs/plan/` — they are not product configuration.

Credential boundary: [docs/reference/credential-storage.md](docs/reference/credential-storage.md). Never commit keys, signing certificates, or personal CVs.

## Project structure

```text
src/routes/            SvelteKit pages + local API
src/lib/               Domain, AI adapters, CV/letter, export, fit
src/lib/ai/prompts/    Prompt factory (one module per step)
src-tauri/             Tauri 2 desktop shell
templates/             Markdown instruction contracts (SCHEMA.md)
docs/                  Design, howto, reference, ADRs
legacy/letter-studio/  Archived Next.js sample desk — not the product
```

Studio pages: `/`, `/setup/ai`, `/app`, `/app/profile`, `/app/templates`, `/app/applications/new`, `/app/applications/[id]`. `/dev/harness` is a **dev-only** visual grid; production and Tauri release return 404.

## Development and testing

Same checks as [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (jobs: **format**, **lint**, **typecheck**, **test**, **build**, **e2e**). CI uses Bun 1.4.3 and `bun install --frozen-lockfile`.

```bash
bun install
bunx playwright install chromium   # once, for component + e2e
bun run check                      # svelte-kit sync && svelte-check
bun run test                       # Vitest server project
bun run test:component -- --run    # Vitest browser / Chromium
bun run test:e2e                   # Playwright, including route axe
bun run lint                       # prettier --check . && eslint .
bun run format                     # prettier --write .
bun run build                      # vite build
```

Desktop (optional): `bun run tauri:dev`, `bun run tauri:build`, `bun run tauri:build:embedded`. Native compile/test on Windows, Ubuntu, and macOS runs from [`.github/workflows/native-check.yml`](.github/workflows/native-check.yml) when `src-tauri/` (and related paths) change. Unsigned Linux/Windows installers: [`.github/workflows/desktop-build.yml`](.github/workflows/desktop-build.yml) on `v*` tags or manual dispatch.

Fixtures use synthetic names only (`John Doe`, `Alex Rivera`, `example.com`). Testing notes: [docs/testing.md](docs/testing.md). Visual Linux baseline: [docs/reference/visual-harness.md](docs/reference/visual-harness.md).

## Documentation

Index: [`docs/README.md`](docs/README.md).

| Document                                                                   | What it is                                   |
| -------------------------------------------------------------------------- | -------------------------------------------- |
| [docs/HOWTO.md](docs/HOWTO.md)                                             | User how-to index (setup, run, AI, CLI, use) |
| [docs/design/SOLUTION_DESIGN.md](docs/design/SOLUTION_DESIGN.md)           | Domain model, pipelines, ports               |
| [docs/design/STACK.md](docs/design/STACK.md)                               | Locked stack and capability matrix           |
| [docs/ROADMAP.md](docs/ROADMAP.md)                                         | First-release plan and open acceptance       |
| [docs/testing.md](docs/testing.md)                                         | Unit, component, e2e, held-out evals         |
| [docs/reference/ai-connection.md](docs/reference/ai-connection.md)         | Wizard kinds and adapters                    |
| [docs/reference/prompt-factory.md](docs/reference/prompt-factory.md)       | Per-step prompt modules                      |
| [docs/reference/desktop-packaging.md](docs/reference/desktop-packaging.md) | Tauri build, lazy Bun, signing               |
| [docs/decisions/](docs/decisions/)                                         | ADRs (Tauri, Drizzle, Material 3)            |
| [CONTRIBUTING.md](CONTRIBUTING.md)                                         | Contributor setup                            |
| [AGENTS.md](AGENTS.md)                                                     | Instructions for coding agents               |
| [SECURITY.md](SECURITY.md)                                                 | Private vulnerability reporting              |

## Status and limitations

**`0.0.1`** on `main`. Workflows (import → template → job → generate → edit → export) are implemented in this repository. [First-release acceptance](docs/plan/MVP_PLAN.md) is still open: live-provider document quality, native WebView/installer verification, and private real-application review are not claimed done.

Known boundaries:

- No hosted demo and no GitHub Releases.
- Grounding is product law, not a guarantee of zero hallucinations on a live model.
- Job URL ingest is best-effort; sign-in pages and title-only listings are not usable descriptions — paste remains the recovery path.
- Uploaded templates map **section order**, not a pixel clone of the source PDF.
- CLI adapters do not run in a bare browser tab.
- Optional SQLite/Turso mirror stores public JSON only; it is not an auth boundary.
- Deep LinkedIn scrape, editable-PDF round-trip, multi-tenant billing, and unattended send are non-goals ([solution design](docs/design/SOLUTION_DESIGN.md#non-goals-v1)).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). Prefer small PRs. `bun run lint`, `bun run check`, and `bun run test` should pass. Do not reintroduce Next.js/React into the product app.

Issues and pull requests are welcome on this repository. Use GitHub Issues for bugs (expected vs actual, OS / browser or desktop, whether AI assist was on).

## Contact & security

Report vulnerabilities privately through the channel described in [SECURITY.md](SECURITY.md) (GitHub Security Advisories when available; otherwise the maintainer’s GitHub profile). Keep technical details out of public issues.

## License

[MIT](LICENSE). Copyright (c) 2026 JordyNicholas. Third-party notices (Roboto Flex OFL-1.1, svelte-tel-input, libphonenumber-js): [NOTICE](NOTICE).
