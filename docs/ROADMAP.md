# Development roadmap — Intro

**Status:** Living snapshot of product completion  
**Companions:** [`design/SOLUTION_DESIGN.md`](./design/SOLUTION_DESIGN.md) · [`design/STACK.md`](./design/STACK.md) · [`reference/ai-integration.md`](./reference/ai-integration.md)

This map answers: what already ships on `main`, what is partial, and what remains to close the v1 development cycle. Prefer this file over chat history when planning the next PR.

---

## Product spine (target)

```text
Landing → AI setup (test) → Import profile → Template → Job (+ company facts)
  → Generate (cv | letter | both) → Edit in-app → Export DOCX | PDF
```

---

## Build-order status

From [`SOLUTION_DESIGN.md`](./design/SOLUTION_DESIGN.md) § Build order:

| # | Milestone | Status | Notes |
| - | --------- | ------ | ----- |
| 1 | Docs lock | **Done** | Design + reference docs; keep in sync with code |
| 2 | SvelteKit + Bun + branding + landing | **Done** | Ink-on-vellum, Newsreader, `/` |
| 3 | AI wizard + `LlmProvider` (noop + Gemini) | **Done** | OpenAI / OpenRouter / Ollama also wired; CLI still desktop-gated |
| 4 | Profile ingest + store | **Done** | PDF/DOCX, paste, **and** URL (best-effort); heuristic structure (LLM prompts ready, unused) |
| 5 | Job ingest + company ladder + fact approval | **Done** | Deterministic extract; LLM extract prompts ready |
| 6 | Letter generate + TipTap + export | **Done** | DOCX wired; PDF = browser print |
| 7 | CV templates (3–5 + blank) + CV generate | **Done** | 5 curated + blank builder |
| 8 | Desktop shell + CLI adapters | **Open** | Ollama done in-browser; CLI + Tauri still open |
| 9 | Uploaded template → schema | **Open** | `kind: 'uploaded'` in schema only |

---

## Shipped on `main` (usable path)

| Area | What works | Where |
| ---- | ---------- | ----- |
| Landing + studio chrome | Brand-first landing; nav; connection chip | `src/routes/+page.svelte`, `StudioNav` |
| AI setup | Wizard (API / Local / CLI / Manual); Gemini test + persist | `/setup/ai`, `POST /api/ai/test` |
| Profile | File / URL / paste ingest, merge, manual editor | `/app/profile`, `api/profile/*` |
| Templates | 5 CV models + blank; 5 letter models | `/app/templates`, `domain/template.ts`, `letter-template.ts` |
| Applications | Job URL→paste, company research, fact approve/reject | `/app/applications/new`, `[id]` |
| Generate | CV + letter; LLM when provider ready, else deterministic | `api/generate/*`, `cv/tailor.ts`, `letter/tailor.ts` |
| Edit | Shared TipTap editor for CV + letter HTML | `LetterEditor.svelte` |
| Export | DOCX download; print-to-PDF | `cv/export.ts`, `letter/export.ts` |
| Prompts | Factory + guardrails; tailor + briefing + connection_test wired | `src/lib/ai/prompts/` |
| Persistence (dev) | Browser `localStorage` / `sessionStorage` | `*-store.ts` modules |
| API secrets | Session vault (`sessionStorage`); no durable plaintext key | `secret-vault.ts`, `connection-store.ts` |
| Tests | Vitest unit coverage for domain / prompts / tailor paths | `src/lib/**/*.test.ts` |

---

## Partial (works, but not the locked end-state)

| Item | Today | Target |
| ---- | ----- | ------ |
| Non-Gemini providers | OpenAI / OpenRouter / Ollama wired | CLI still desktop-gated |
| CLI kind | Blocked with `external_blocked` in browser | Desktop shell + CLI adapter |
| Secrets | API key in `sessionStorage`; metadata in `localStorage` | OS keychain on desktop |
| Persistence | `localStorage` (profile/apps) + session secret | Drizzle + libSQL (desktop file) / optional Turso |
| PDF export | `window.print()` | Dedicated PDF render adapter from draft HTML |
| Draft model | `Application.cvHtml` / `letterHtml` strings | Optional richer `DocumentDraft` if TipTap needs structured sections |
| Ingest / extract LLM assist | Prompt modules exist; heuristics run | Optional LLM normalize / extract behind same ports |
| Hexagonal ports | Folder modules at the edge | Named port interfaces only if a second adapter lands |
| AI reconfigure route | Studio **AI** → `/setup/ai` | Keep single wizard URL (no separate `/app/settings/ai` unless UX needs it) |
| Manual mode | Studio + **deterministic** generate | Documented; LLM path stays off until a ready connection |

---

## Remaining work to complete the v1 cycle

Ordered for dependency, not calendar effort. Each row is a sensible PR-sized slice.

### A — Close the AI surface (browser)

1. ~~**OpenAI adapter**~~ — **done**
2. ~~**OpenRouter adapter**~~ — **done**
3. ~~**Ollama adapter**~~ — **done**
4. ~~**Secret handling**~~ — **done** (session vault; desktop keychain still open with §8)
5. **Optional LLM ingest/extract** — wire `ingest_*` / `normalize_profile` / `extract_*` behind feature flags or “assist” toggle; keep heuristic fallback.

### B — Desktop shell + CLI (build order §8)

6. **Desktop wrapper** — Tauri (or locked equivalent) around the SvelteKit UI.
7. **Capability gating** — enable CLI kind only in desktop; keep browser messaging.
8. **One CLI adapter** — Gemini CLI **or** Cursor CLI (see `ai-connection.md` priority).
9. **Local SQLite path** — Drizzle + libSQL file for profile / applications / connection metadata (keys still vaulted).

### C — Templates & export (build order §9 + polish)

10. **Uploaded template → schema** — DOCX/PDF upload → section-order map (inspiration, not pixel clone).
11. **PDF export adapter** — real PDF bytes from TipTap HTML (print remains as fallback).
12. **Export UX** — choose DOCX / PDF / both at download time (solution design).

### D — Quality & release hardening

13. **Playwright E2E** — setup wizard + generate smoke (stack “later”).
14. **ADR for stack deltas** — when Drizzle / Tauri / PDF lib land, add `docs/decisions/` + update `STACK.md` in the same PR.
15. **Manual copy / CTA audit** — ensure Manual-only messaging matches deterministic generate (no “generate disabled” when buttons work).
16. **Grounding / allowlist regression suite** — expand tests around invent-vs-omit for tailor + briefing.

### Out of v1 (non-goals stay)

- Multi-tenant SaaS model billing
- Pixel-perfect clone of arbitrary CV PDFs
- Deep LinkedIn scrape as primary profile source
- Editable PDF round-trip
- Fully automatic send without user review

---

## Suggested next PRs

| Priority | PR theme | Unblocks |
| -------- | -------- | -------- |
| P1 | PDF export adapter | Matches “export DOCX \| PDF” promise |
| P2 | Desktop shell + CLI | Build order §8 |
| P2 | Uploaded template → schema | Build order §9 |
| P3 | Drizzle persistence | Survive browser clears; desktop file |
| P3 | Playwright smoke | Release confidence |

---

## How to keep this file honest

When a milestone ships:

1. Move the row from **Remaining** / **Partial** to **Shipped**.
2. Update the build-order table status.
3. Touch companion docs (`STACK.md`, `ai-integration.md`, `SOLUTION_DESIGN.md`) in the **same** PR.
