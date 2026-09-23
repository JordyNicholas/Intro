# Development roadmap — Intro

**Status:** Living snapshot of product completion  
**Companions:** [`design/SOLUTION_DESIGN.md`](./design/SOLUTION_DESIGN.md) · [`design/STACK.md`](./design/STACK.md) · [`reference/ai-integration.md`](./reference/ai-integration.md) · [`decisions/`](./decisions/)

This map answers: what already ships on `main`, what is partial, and what remains to close the v1 development cycle. Prefer this file over chat history when planning the next PR.

---

## Product spine (target)

```text
Landing → AI setup (test) → Import profile → Template → Job (+ company facts)
  → Generate (cv | letter | both) → Edit in-app → Export DOCX | PDF
```

---

## Build-order status

| # | Milestone | Status | Notes |
| - | --------- | ------ | ----- |
| 1 | Docs lock | **Done** | Design + reference docs; keep in sync with code |
| 2 | SvelteKit + Bun + branding + landing | **Done** | Ink-on-vellum, Newsreader, `/` |
| 3 | AI wizard + `LlmProvider` | **Done** | noop, Gemini, OpenAI, OpenRouter, Ollama; CLI when desktop |
| 4 | Profile ingest + store | **Done** | PDF/DOCX, paste, URL; optional LLM assist |
| 5 | Job ingest + company ladder + fact approval | **Done** | Deterministic + optional LLM assist |
| 6 | Letter generate + TipTap + export | **Done** | DOCX + pdf-lib PDF; print preview |
| 7 | CV templates (3–5 + blank) + CV generate | **Done** | 5 curated + blank + uploaded |
| 8 | Desktop shell + CLI adapters | **Done** | Tauri 2 scaffold (`tauri:dev` / `tauri:build`); CLI gated by `INTRO_DESKTOP`; keychain commands; Drizzle sync + pull-on-empty |
| 9 | Uploaded template → schema | **Done** | DOCX/PDF → section-order map |

---

## Shipped on `main` (usable path)

| Area | What works | Where |
| ---- | ---------- | ----- |
| Landing + studio chrome | Brand-first landing; nav; connection chip | `src/routes/+page.svelte`, `StudioNav` |
| AI setup | Wizard (API / Local / CLI / Manual); multi-provider test | `/setup/ai`, `POST /api/ai/test` |
| Profile | File / URL / paste + optional AI assist | `/app/profile`, `api/profile/*` |
| Templates | 5 CV + blank + uploaded-from-file | `/app/templates`, `infer-template-schema.ts` |
| Applications | Job + company research (+ assist) + generate | `/app/applications/*` |
| Export | DOCX + PDF + Print | `export/pdf.ts` (Newsreader embed, letter/CV presets) |
| Secrets | Session vault (browser) · keychain adapter (desktop) | `secret-vault.ts` |
| Durable sync | Opt-in Drizzle/libSQL mirror + pull-on-empty + template prefs | `INTRO_DATABASE_URL`, `/api/sync`, `hydrateFromMirrorIfEmpty` |
| Desktop | Tauri 2 + CLI + keychain + `ensure_studio` sidecar spawn | `src-tauri/`, `studio:serve` |
| CI | Unit, check, Playwright; unsigned Linux desktop build | `.github/workflows/` |
| E2E | Playwright smoke | `e2e/smoke.spec.ts` |

---

## Partial (polish / later)

| Item | Today | Later |
| ---- | ----- | ----- |
| Signed installers | Unsigned `tauri:build` + CI Linux job; macOS sign job placeholder | Enable signing when CI secrets exist |
| Embedded runtime | `ensure_studio` spawns `bun run studio:serve` from checkout | Ship Bun/Node binary inside the installer |

---

## Remaining after v1 closeout

Out of scope / non-goals stay (SaaS billing, pixel clone, deep LinkedIn scrape, editable PDF round-trip, auto-send).

Follow-ups if desired: enable signed releases in CI, embed a Bun/Node runtime in the package.

---

## How to keep this file honest

When a milestone ships, update status here and companion docs in the **same** PR.
