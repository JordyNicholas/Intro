# Solution design — Intro

**Status:** Locked for implementation planning  
**Scope:** Domain model, ports & adapters, pipelines, prompt library, UX flow wiring.  
**Companions:** [`STACK.md`](./STACK.md) · [`../reference/branding.md`](../reference/branding.md) · [`../reference/ai-connection.md`](../reference/ai-connection.md)

---

## Product spine

```text
Landing → AI setup (test) → Import profile → Template → Job (+ company facts)
  → Generate (cv | letter | both) → Edit in-app → Export DOCX | PDF
```

Outputs are optional: user selects **CV**, **Cover letter**, or **both**. Shared inputs; branched generate prompts.

---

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
  job, companyFacts[],
  outputs: ("cv" | "letter")[],
  cvDraft?, letterDraft?,
  status
}

DocumentDraft {
  // structured sections for TipTap binding
  title?, blocks[]
}

AiConnection  // see ai-connection.md
```

**Allowlist for generation:** Profile facts + **approved** CompanyFacts (+ job raw text for keyword alignment). Nothing else may appear as a hard claim.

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

1. **PDF/DOCX export** → parse → structure
2. **LinkedIn URL** → fetch if possible → structure
3. **Paste** → structure
4. Manual form always available

Each path has its own prompt module (`ingest_pdf` | `ingest_linkedin_url` | `ingest_paste`) + shared `normalize_profile`.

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
3. Uploaded model — map to schema (inspiration, not pixel clone)

---

## Prompt library + builder

```text
src/lib/ai/prompts/          # $lib — see docs/reference/prompt-factory.md
  types.ts · guardrails.ts · builder.ts
  ingest_pdf.ts · ingest_linkedin_url.ts · ingest_paste.ts
  normalize_profile.ts
  extract_job.ts · extract_company.ts
  brief_company.ts           # intermediate CompanyBriefing
  tailor_cv.ts · tailor_letter.ts
  connection_test.ts
```

**Builder:** `buildPrompt(step, input)` → `{ messages, schema }` for `LlmProvider.completeJson`.

**Product story:** profile + job + approved facts → `brief_company` → tailored CV/letter. Enrich by relating overlap; never invent.

**Guardrails (factual steps):** `PRODUCT_PREFACE` + anti-hallucination + formal tone; use only allowlisted Profile + approved CompanyFacts (+ briefing); omit rather than guess; match EN/PT.

**Wired today:** `brief_company` (inside tailor), `tailor_cv`, `tailor_letter`, `connection_test`. Ingest/extract modules exist so path variants stay maintainable as LLM assist lands.

**Models:** CV templates (`templateId` + `guidance[]`); letter models (`letterTemplateId` + slots/guidance) in `src/lib/domain/letter-template.ts`.

**Post-validators (code, mandatory):** allowlist grounding checks in `briefCompany` / `tailorCv` / `tailorLetter`; deterministic fallback on failure.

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

| Route (indicative)       | Screen                          |
| ------------------------ | ------------------------------- |
| `/`                      | Marketing landing (brand-first) |
| `/setup/ai`              | AI connection wizard            |
| `/app`                   | Studio home (applications list) |
| `/app/profile`           | Profile editor                  |
| `/app/templates`         | Template picker / blank builder |
| `/app/applications/new`  | Job + outputs + generate        |
| `/app/applications/[id]` | TipTap edit + preview           |
| `/app/settings/ai`       | Reconfigure connection          |

Gate: entering generate without `AiConnection.status === "ready"` redirects to setup (unless manual and user only edits).

---

## Export

- **Source of truth:** TipTap-bound `DocumentDraft` in store
- **DOCX** and **PDF** are render adapters
- User chooses format(s) at download time

---

## Legacy letter studio

Current Next.js `buildLetter` / `LetterStudio` remains the factual letter baseline until the SvelteKit studio absorbs:

- PROFILE allowlist discipline
- EN/PT letter structure
- Print/PDF expectations

Migration plan: port PROFILE + letter section model into domain; TipTap letter template mirrors today’s one-page constraints; deterministic fallback without AI still available.

---

## Build order

1. Docs lock (this PR)
2. SvelteKit + Bun scaffold + branding tokens + landing
3. AI wizard + `LlmProvider` (noop + Gemini)
4. Profile ingest (PDF → paste; URL later) + store
5. Job ingest + company ladder + fact approval
6. Letter generate + TipTap edit + export (reuse letter quality bar)
7. CV templates (3–5 + blank) + CV generate
8. Desktop shell + CLI/Ollama adapters
9. Uploaded template → schema

---

## Non-goals (v1)

- Multi-tenant SaaS billing for model usage
- Pixel-perfect clone of arbitrary CV PDFs
- Deep LinkedIn scrape as the primary profile source
- Editable PDF round-trip
- Replacing user review with fully automatic send
