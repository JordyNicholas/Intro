# Development roadmap — Intro

**Status:** Living snapshot of product completion  
**Companions:** [`design/SOLUTION_DESIGN.md`](./design/SOLUTION_DESIGN.md) · [`design/STACK.md`](./design/STACK.md) · [`reference/ai-integration.md`](./reference/ai-integration.md) · [`decisions/`](./decisions/) · [`plan/MVP_PLAN.md`](./plan/MVP_PLAN.md)

**First quality milestone (16 Nov 2026):** the core Intro flow (profile → job → generate → review → export) produces a useful CV and cover letter in a real-world scenario.

> O primeiro marco de qualidade vem a partir do momento que o fluxo base do Intro produzir um CV e Cover Letters úteis em um cenário real.

How we verify it, the four slices, and current grounding/wizard behavior: [`plan/MVP_PLAN.md`](./plan/MVP_PLAN.md). The milestone is met when the slice-1 CI golden set is clean **and** Jordy’s manual run (after slices 1 and 2, real profile, 2–3 real postings, nothing committed) would send the documents with at most small edits.

This map answers: what already ships on `main`, what is partial, and what remains to close the v1 development cycle. Prefer this file over chat history when planning the next PR.

---

## Product spine (target)

```text
Landing → AI setup (test) → Import profile → Template → Job (+ company facts)
  → Generate (cv | letter | both) → Edit in-app → Export DOCX | PDF
```

---

## Build-order status

| #   | Milestone                                   | Status   | Notes                                                                                                                         |
| --- | ------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1   | Docs lock                                   | **Done** | Design + reference docs; keep in sync with code                                                                               |
| 2   | SvelteKit + Bun + branding + landing        | **Done** | Ink-on-vellum, Newsreader, `/`                                                                                                |
| 3   | AI wizard + `LlmProvider`                   | **Done** | noop, Gemini, OpenAI, OpenRouter, Ollama; CLI when desktop                                                                    |
| 4   | Profile ingest + store                      | **Done** | PDF/DOCX, paste, URL; optional LLM assist                                                                                     |
| 5   | Job ingest + company ladder + fact approval | **Done** | Deterministic + optional LLM assist                                                                                           |
| 6   | Letter generate + TipTap + export           | **Done** | DOCX + pdf-lib PDF; print preview                                                                                             |
| 7   | CV templates (3–5 + blank) + CV generate    | **Done** | 6 curated + blank + uploaded                                                                                                  |
| 8   | Desktop shell + CLI adapters                | **Done** | Tauri 2 scaffold (`tauri:dev` / `tauri:build`); CLI gated by `INTRO_DESKTOP`; keychain commands; Drizzle sync + pull-on-empty |
| 9   | Uploaded template → schema                  | **Done** | DOCX/PDF → section-order map                                                                                                  |

---

## Shipped on `main` (usable path)

| Area                    | What works                                                                                                                                             | Where                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Landing + studio chrome | Brand-first landing; nav; connection chip; theme toggle                                                                                                | `src/routes/+page.svelte`, `StudioNav`, `ThemeToggle`                     |
| AI setup                | Wizard (API / Local / CLI / Manual); multi-provider test                                                                                               | `/setup/ai`, `POST /api/ai/test`                                          |
| Profile                 | File / URL / paste + optional AI assist                                                                                                                | `/app/profile`, `api/profile/*`                                           |
| Templates               | 6 CV + blank + uploaded-from-file                                                                                                                      | `/app/templates`, `infer-template-schema.ts`                              |
| Applications            | Job + company research (+ assist) + fact review, then generate; optional **fit map** from the profile; TipTap edits prose; PDF and print use the draft | `/app/applications/*`, [`reference/fit-map.md`](./reference/fit-map.md)   |
| Export                  | DOCX + PDF + Print                                                                                                                                     | `export/pdf.ts` (Times; the print dialog uses the same layout as the PDF) |
| Secrets                 | Session vault (browser) · keychain adapter (desktop)                                                                                                   | `secret-vault.ts`                                                         |
| Durable sync            | Opt-in Drizzle/libSQL mirror + pull-on-empty + template prefs                                                                                          | `INTRO_DATABASE_URL`, `/api/sync`, `hydrateFromMirrorIfEmpty`             |
| Desktop                 | Tauri 2 + packaged studio + lazy Bun (optional embed)                                                                                                  | `tauri:build` / `tauri:build:embedded`, `ensure_studio`                   |
| CI                      | Unit/e2e; unsigned Linux+Windows; signed macOS/Windows when secrets set                                                                                | `.github/workflows/`                                                      |
| E2E                     | Playwright smoke                                                                                                                                       | `e2e/smoke.spec.ts`                                                       |

---

## Partial (polish / later)

| Item              | Today                                                    | Later                                                |
| ----------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| Signed installers | CI jobs when Apple/Windows secrets exist                 | Add secrets and cut a `v*` tag                       |
| Sidecar size      | Default slim installers; Bun lazy-downloaded to app data | Keep `tauri:build:embedded` for offline / air-gapped |

---

## Product polish phases (post-v1 spine)

Strategy locks: browser LinkedIn walkthrough first; generate→edit MVP; assist opt-in; desktop-first / mobile later; no chat UI; Manual first-class.

| Phase | Name              | Status             | Items                                                                                              |
| ----- | ----------------- | ------------------ | -------------------------------------------------------------------------------------------------- |
| 1     | Demo-ready studio | **Done** (#29)     | U1–U6 wizard/profile/spine/templates/motion                                                        |
| 2     | Assist honesty    | **Done** (#30)     | A2–A4, A6 grounding / via / fallback / repair                                                      |
| 3     | Snappy craft      | **Done** (this PR) | P1 lazy TipTap+export · P2 debounce persist · P4 parallel about fetches · P3 Bun download progress |
| 4     | Revise-in-place   | **Done** (this PR) | **A1** — select paragraph/section → one grounded rewrite (no chat)                                 |

---

## Deferred — after Phases 1–4

Work deliberately held until the phase sequence above finished. Status updates as items ship:

| ID / track          | Item                                                                                                                                                                                                                                     | Status / notes                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **A5**              | Ollama live model list from `/api/tags`                                                                                                                                                                                                  | **Done** — wizard + `GET /api/ai/ollama-models`                  |
| **P5**              | CI bundle budget + deeper generate/export e2e                                                                                                                                                                                            | **Done** — source budget guard + e2e                             |
| **U7**              | Mobile chrome + desktop left-rail                                                                                                                                                                                                        | **Done** — sticky rail on `md+`, horizontal nav on small screens |
| **Release**         | Signed installers + maintainer CI secrets                                                                                                                                                                                                | Checklist + bump script shipped; signing still needs secrets     |
| **Skipped for v1+** | Multi-agent, RAG / deep LinkedIn scrape, career-coach chat, TipTap streaming as prerequisite, embeddings, replacing TipTap/pdf-lib, Drizzle-as-primary / CRDT, SaaS billing, pixel-perfect CV clones, editable PDF round-trip, auto-send | Still out of scope                                               |

Optional anytime: more CV/letter models beyond `yale-ocs` / `europass-motivation`, further contributor UX polish.

---

## Remaining / follow-ups

**MVP slices** (see [`plan/MVP_PLAN.md`](./plan/MVP_PLAN.md)): (1) grounding — this track; (2) full fit map — **Done** (#141), [`reference/fit-map.md`](./reference/fit-map.md); (3) useful review and (4) reliable AI only for gaps the milestone test still shows after 1+2.

Generate-quality Phases 1–4 and the three OOS follow-ups (studio lang, soft one-page warn, deeper e2e) closed in #50; see [`backlog/generate-quality.md`](./backlog/generate-quality.md). Job fetch, company facts, paper layout, and desk review shipped in #51. Permanent skips stay listed there / under **Skipped for v1+** above.

Also see **Deferred — after Phases 1–4** above for older polish IDs.

**Template Markdown contracts** (this track): locked schema + first-batch `INSTRUCTION.md` under `templates/` — see [`../templates/SCHEMA.md`](../templates/SCHEMA.md). **JobSpec slices A–B shipped** — `buildJobSpec` feeds tailor/revise prompts; claim grounding is separate from JD vocabulary and experience is not dropped in silence. Wizard defaults (slice C) remain on hold. Next batch (Princeton / Cambridge / `stanford-email` / richer Oxford–Yale) needs sources; do not invent institutional rules.

**E-JobSpec:** editable `Application.jobSpec` (`keywords` / `mustHave` / `excerpt` + `edited` / `sourceHash`) is the posting-vocabulary source for `tailor_cv` / `tailor_letter` / `revise_in_place`. `POST /api/job/spec` extracts it with Valibot + one repair and the E-F2a status envelope (`schema_invalid` / `aborted` / `no_provider`; `invalid_json` only for a bad request body). Claim audit still treats job-only vocabulary as unsupported. **E-F2a** structured `tailor_cv` envelope remains as shipped in #101/#104. **E-F2b** (provider-native structured output) and letter/revise schemas remain later. A screen-level e2e for the new envelope is follow-up — current Playwright generate coverage is Manual/deterministic. Deterministic contract fixtures (stacked, `src/lib/eval/`) replay cassette `LlmProvider`s and a mutation matrix against the tailor envelope **and** `extract_job_spec` (8 synthetic posts, failure cassettes, grounding / language / injection checks, JobSpec-not-a-claim-source invariant).

---

## How to keep this file honest

When a milestone or polish phase ships, update status here and companion docs in the **same** PR.
