# Solution design — Intro

**Status:** Locked architecture; implementation status in [`../ROADMAP.md`](../ROADMAP.md)  
**Scope:** Domain model, ports & adapters, pipelines, prompt library, UX flow wiring.  
**Companions:** [`STACK.md`](./STACK.md) · [`../ROADMAP.md`](../ROADMAP.md) · [`../reference/branding.md`](../reference/branding.md) · [`../reference/ai-connection.md`](../reference/ai-connection.md) · [`../reference/fit-map.md`](../reference/fit-map.md)

---

## Product spine

See the [first-release roadmap](../ROADMAP.md) for the audit, planned changes, and acceptance gates. This document describes the architecture at the baseline.

```text
Landing → AI setup (test) → Import profile → Template → Job (+ company facts)
  → Generate (cv | letter | both) → Edit in-app → Export DOCX | PDF
```

Outputs are optional: user selects **CV**, **Cover letter**, **fit map**, or a combination. Shared inputs; branched generate prompts. A map-only application has empty `outputs` and `fit.enabled`.

---

## Approved AI engineering extension

See the [implementation plan and final target diagram](../plan/AI_ENGINEERING_PLAN.md#3-final-proposed-system-design). This is a staged extension to the current ports-and-adapters design, not a description of shipped behavior.

- Readers return structured blocks and source anchors. Base CV and LinkedIn mappers are separate; reviewed corrections are authoritative.
- Exact and lexical matching remain available. Optional on-device vectors retrieve candidates, not verdicts. Persist vectors only in a rebuildable device-local cache.
- The existing Fit review gate is authoritative for Manual and assisted Draft. Versioned approvals carry profile evidence and approved employer facts in separate scopes. Relevant changes invalidate approvals and stale writes without deleting saved drafts.
- Provider suggestions are completion-only and validated by Intro. DeepEval is an advisory dev/CI experiment, not an app or release dependency. Document export remains code-owned.

### Profile language boundaries

The Studio language selects a separate English or Brazilian Portuguese profile.
Imports check the extracted text locally before mapping or AI assistance. A
different detected language offers a switch and a separate confirmation; mixed
or unconfirmed text never writes to either profile. This is a conservative
heuristic, not translation or proof of language for ambiguous fragments. Names
and technical labels need not be translated.

Existing single-profile data is preserved as a downloadable legacy record and
is not copied into either active profile. Existing applications keep their
original linked evidence; changing Studio language does not rebind an
application. The optional SQLite mirror stores separate rows for each device
and profile language without rewriting the legacy record.

## Architecture

Intro is **ports and adapters** (hexagonal), desktop-first.

```text
                 ┌─────────────────────────────┐
                 │  domain / application         │
                 │  Profile, Template,           │
                 │  Application, CompanyFact,    │
                 │  DocumentDraft, AiConnection  │
                 │  use cases                    │
                 └──────────────┬────────────────┘
                                │ ports
          ┌─────────┬───────────┼───────────┬──────────┐
          ▼         ▼           ▼           ▼          ▼
     LlmProvider  JobFetch  CompanyFetch  DocParser  DocExport
     ProfileStore TemplateStore           AiVault
          │         │           │           │          │
          └─────────┴───────────┴───────────┴──────────┘
                     SvelteKit routes + desktop shell
```

**Dependency rule:** domain/application never import SvelteKit, Bun APIs, vendor SDKs, TipTap, or fetch HTML parsers. Adapters live at the edge.

**Implementation note:** v1 uses folder modules under `src/lib/` (`ai/`, `profile/`, `job/`, `cv/`, `letter/`) rather than formal `ports/` packages. Named port interfaces appear when a second adapter for that concern lands.

---

## Domain model (v1)

```ts
Profile {
  identity, summary?,
  experience[], education[], skills[],
  languages[], links[],
  rawSources[]        // provenance: pdf | url | paste
}

Template {
  id, kind: curated | blank | uploaded,
  schema,             // section order / density
  name
}

CompanyFact {
  claim, sourceType, sourceUrl?,
  status: proposed | approved | rejected
}

JobTarget {
  source: url | paste,
  url?, rawText, parsed?
}

Application {
  profileId, templateId,          // CV model
  letterTemplateId?,              // cover-letter model
  lang: "en" | "pt",              // whole-process language (briefing + CV + letter + revise)
  job, companyFacts[],
  jobSpec?,               // editable posting vocab { keywords, mustHave, excerpt, edited, sourceHash }
  outputs: ("cv" | "letter")[],  // empty only when fit.enabled
  fit?: { enabled: boolean, completedAt?: string }, // ISO 8601 UTC; map payload never stored
  cvDraft?, letterDraft?,
  status
}

DocumentDraft {
  // optional structured TipTap binding — v1 stores HTML on Application
  title?, blocks[]
}

AiConnection  // see ai-connection.md
```

**Drafts today:** `Application.cvHtml` and `Application.letterHtml` (TipTap-bound HTML). A richer `DocumentDraft` remains optional if structured sections become necessary.

**Language:** `Application.lang` is the single language for briefing, CV, letter, and revise. Legacy `cvLang` / `letterLang` are read aliases only.

**Fit map (E-F3a / E-F3b / U-F3-13):** `createApplication({ fit?: boolean })` records `{ enabled: true }` when `fit` is true. Empty `outputs` is allowed only then; otherwise it throws `no_output_selected`. Unchecking keeps `completedAt`. "Mapa pronto" is `enabled && completedAt`. The map payload is never stored. `buildFitMap({ spec, profile, lang, jobText? })` is a pure, deterministic gate (`jd_empty` | `profile_empty`) over JobSpec + a profile-only evidence corpus (`src/lib/profile/evidence.ts`). An invalid stored `fit` is dropped without discarding the application. The Fit card is gated by `FIT_CARD_SELECTABLE` alone. Desk UI: [`FitMapView`](../../src/lib/components/FitMapView.svelte). Spec: [`../reference/fit-map.md`](../reference/fit-map.md) (§4.15 evidence, §10.9 wizard, §10.10 panel).

**Allowlist for generation:** Profile facts + **approved** CompanyFacts are **claims** (employers, dates, metrics). JobSpec (`keywords` / `mustHave` / excerpt) is **vocabulary** for overlap — JD wording may appear in rewrites; it must not invent career facts. Nothing else may appear as a hard claim.

---

## Use cases

| Use case                           | AI?                       | Notes                               |
| ---------------------------------- | ------------------------- | ----------------------------------- |
| `configureAi` / `testAiConnection` | probe only                | Wizard                              |
| `ingestProfilePdf`                 | optional structure assist | Parser first; LLM normalize         |
| `ingestProfileUrl`                 | optional                  | Best-effort fetch; fail → PDF/paste |
| `ingestProfilePaste`               | optional                  | Structure pass                      |
| `normalizeProfile`                 | yes                       | Merge partials → Profile            |
| `selectTemplate`                   | no                        | Curated / blank / upload→schema     |
| `ingestJob`                        | light extract             | URL then paste fallback             |
| `researchCompany`                  | extract only              | Fallback ladder below               |
| `approveCompanyFacts`              | no                        | User gate                           |
| `generateDocuments`                | yes                       | Honors `outputs[]`                  |
| `updateDraft`                      | no                        | TipTap edits                        |
| `exportDocument`                   | no                        | DOCX / PDF                          |

---

## Intake priorities (pipelines differ, destination shared)

### Profile

1. **PDF/DOCX export** → general CV parser → structure
2. **LinkedIn PDF export** → dedicated parser (known layout) → same Profile, labeled as the LinkedIn source
3. **LinkedIn / profile URL** → fetch if possible → structure
4. **Paste** → structure
5. Manual form always available

Each path uses heuristic parsers, then optional shared `normalize_profile` when `assist` is on.

### Job

1. **URL** fetch
2. On failure/empty → **paste** (keep URL for reference)

### Company facts fallback ladder

1. Job post blurb / metadata
2. Company website (user-pasted or discovered)
3. About / careers subpages
4. User notes
5. Optional LinkedIn company (only with a reliable path later)
6. **Skip** — tailor from job + profile only

Facts land as `proposed`; generation uses **approved** only (or explicit “approve all proposed” action).

### Templates

1. Curated library (3–5) — default
2. Blank model — user builds structure
3. Uploaded model — map to schema (inspiration, not pixel clone) — **shipped** via `/app/templates` + `inferTemplateSchemaFromText`

---

## Prompt library + builder

```text
src/lib/ai/prompts/          # $lib — see docs/reference/prompt-factory.md
  types.ts · guardrails.ts · builder.ts
  normalize_profile.ts
  extract_job.ts · extract_job_spec.ts · extract_company.ts
  brief_company.ts           # intermediate CompanyBriefing
  tailor_cv.ts · tailor_letter.ts
  connection_test.ts
```

**Builder:** `buildPrompt(step, input)` → `{ messages, schema }` for `LlmProvider.completeJson`.

**Product story:** profile + job + approved facts → `brief_company` → tailored CV/letter. Enrich by relating overlap; never invent.

**Guardrails (factual steps):** `PRODUCT_PREFACE` + anti-hallucination + formal tone; use only allowlisted Profile + approved CompanyFacts (+ briefing); omit rather than guess; match EN/PT.

**Wired today:** optional profile normalization, job and company extraction, JobSpec extraction, company briefing inside both tailor paths, CV and letter tailoring, selected-text revision, and connection testing. See [the prompt factory](../reference/prompt-factory.md) for route wiring.

**Models:** CV templates (`templateId` + Markdown `INSTRUCTION.md` / `guidance[]`); letter models (`letterTemplateId` + slots/guidance) in `src/lib/domain/letter-template.ts`. Contracts: `templates/SCHEMA.md`.

**Post-validators (code, mandatory):** claim vs JobSpec-vocab grounding in `briefCompany` / `tailorCv` / `tailorLetter`; keep prior section/paragraph content (or fall back) instead of omitting ungrounded experience.

---

## LlmProvider port

```ts
interface LlmProvider {
	completeJson<T>(input: {
		messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
		schema: unknown; // Valibot / JSON Schema
		timeoutMs?: number;
	}): Promise<T>;
}
```

Registry resolves from `AiConnection` (see [`ai-connection.md`](../reference/ai-connection.md)). `noop` returns fixtures for tests.

---

## UX flow wiring

| Route                    | Screen                                            |
| ------------------------ | ------------------------------------------------- |
| `/`                      | Marketing landing (brand-first)                   |
| `/setup/ai`              | AI connection wizard (also reconfigure)           |
| `/app`                   | Studio home (applications list)                   |
| `/app/profile`           | Profile editor                                    |
| `/app/templates`         | Template picker / blank builder                   |
| `/app/applications/new`  | Job + outputs + company facts                     |
| `/app/applications/[id]` | One app language · shared facts → side-by-side CV | letter |

Gate: studio routes require a configured connection (`ready` or `manual`); otherwise redirect to `/setup/ai`. Manual mode allows deterministic generate (no LLM). LLM generate needs `status === "ready"` with a resolved provider.

---

## Export

- **Draft content:** TipTap-bound HTML on `Application` (`cvHtml` / `letterHtml`). `cvDraftLayout` and `letterDraftLayout` keep the model used at generation independently of TipTap HTML. Older drafts recover their layout from the generated wrapper or the saved model. The editor and exporters use the saved layout, and regeneration replaces it.
- **DOCX:** render adapter (`docx` + download) — shipped
- **PDF:** `pdf-lib` text adapter from HTML lines — shipped; browser print remains as preview fallback
- User chooses DOCX / PDF / print at download time

---

## Legacy letter studio

Current Next.js `buildLetter` / `LetterStudio` remains the factual letter baseline until the SvelteKit studio absorbs:

- PROFILE allowlist discipline
- EN/PT letter structure
- Print/PDF expectations

Migration plan: port PROFILE + letter section model into domain; TipTap letter template mirrors today’s one-page constraints; deterministic fallback without AI still available.

---

## Build order

Status summary — detail and next PRs in [`../ROADMAP.md`](../ROADMAP.md).

1. Docs lock — **done**
2. SvelteKit + Bun scaffold + branding tokens + landing — **done**
3. AI wizard + `LlmProvider` (noop + Gemini + OpenAI + OpenRouter + Ollama) — **done** (CLI desktop-gated)
4. Profile ingest (PDF/DOCX → paste + URL best-effort) + store — **done**
5. Job ingest + company ladder + fact approval — **done**
6. Letter generate + TipTap edit + export — **done** (DOCX + pdf-lib PDF; print preview)
7. CV templates (3–5 + blank) + CV generate — **done**
8. Desktop shell + CLI adapters — **done** (Tauri ADR/scaffold; CLI when `INTRO_DESKTOP=1`; Drizzle sync opt-in)
9. Uploaded template → schema — **done**

---

## Non-goals (v1)

- Multi-tenant SaaS billing for model usage
- Pixel-perfect clone of arbitrary CV PDFs
- Deep LinkedIn scrape as the primary profile source
- Editable PDF round-trip
- Replacing user review with fully automatic send
