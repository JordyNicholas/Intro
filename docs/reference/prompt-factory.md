# Prompt factory — Intro

**Status:** Living  
**Companions:** [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md) · [`ai-connection.md`](./ai-connection.md) · [`ai-integration.md`](./ai-integration.md)

Intro’s product core is **LLM generation grounded in user data**. Prompts are not buried in adapters — each pipeline step owns a module; a factory composes them.

**Product goal (every factual step):** map profile + job + approved company facts → relate overlap → tailor a dedicated CV and/or cover letter. Enrich by relating and rephrasing; never invent employers, metrics, or culture claims.

---

## Layout

```text
src/lib/ai/prompts/
  types.ts                 # PromptStep, PromptModule, BuiltPrompt
  guardrails.ts            # PRODUCT_PREFACE + CORE_GUARDRAILS
  builder.ts               # registry + buildPrompt(step, input)
  connection_test.ts
  normalize_profile.ts     # shared after heuristic PDF/URL/paste ingest
  extract_job.ts
  extract_job_spec.ts
  extract_company.ts
  brief_company.ts         # intermediate company briefing
  review_relevance.ts      # offline bounded nomination review pilot
  tailor_cv.ts             # historical v2 replay
  grounded-tailor-cv.ts    # wired → generate CV after Fit
  cv-writing-policy.ts      # shared versioned policy + bundled model guide
  tailor_letter.ts         # wired → generate letter
  index.ts
```

(Design doc historically said `src/modules/ai/prompts/`; implementation lives under `$lib/ai/prompts` to match the SvelteKit app.)

---

## Contract

```ts
type PromptModule<TContext> = {
	step: PromptStep;
	useGuardrails: boolean;
	instructions: string;
	schema: JsonSchema;
	buildContext: (input: TContext) => unknown; // slices user data for the LLM
};

function buildPrompt(step: PromptStep, input: unknown): BuiltPrompt;
// → { step, messages, schema } for LlmProvider.completeJson
```

**Factory flow:** look up module → `buildContext(userData)` → system = `PRODUCT_PREFACE` + anti-hallucination / tone rules (when enabled) + step instructions → user = JSON context → return messages + schema.

---

## Pipeline (complementary steps)

```text
normalize_profile (optional cleanup of flat fields after parsing; history stays unchanged)
        ↓
extract_job + extract_company  →  proposed facts (user approves)
        ↓
extract_job_spec  →  editable JobSpec (keywords / mustHave / excerpt)
        ↓
brief_company  →  factRefs → CompanyBriefing (built by Intro)
        ↓
tailor_cv  /  tailor_letter  (relationship + briefing + allowlist + jobSpec + templateInstruction)
```

Each step feeds the next. Tailor steps consume the briefing; they do not invent a company story.

---

## Steps & wiring today

| Step                                                                                                                                                                                                                                 | Module | Runtime                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | --------------------------------------------------------------------------------------- |
| `connection_test`                                                                                                                                                                                                                    | yes    | AI setup test (no product preface)                                                      |
| `normalize_profile`                                                                                                                                                                                                                  | yes    | Heuristic primary; optional LLM normalize via `assist` on profile ingest                |
| `extract_job` / `extract_company`                                                                                                                                                                                                    | yes    | Deterministic primary; optional LLM refine via `assist` on job + company research       |
| `extract_job_spec`                                                                                                                                                                                                                   | yes    | `POST /api/job/spec` — Valibot + one repair; `Application.jobSpec` is tailor vocabulary |
| `brief_company`                                                                                                                                                                                                                      | yes    | Built inside `tailorCv` / `tailorLetter` via `briefCompany()`; persisted on Application |
| `tailor_cv` / `tailor_letter`                                                                                                                                                                                                        | yes    | `/api/generate/cv` · `/api/generate/letter`                                             |
| `revise_in_place`                                                                                                                                                                                                                    | yes    | `/api/revise` — TipTap selection rewrite on application edit (same allowlist grounding) |
| Both tailor paths: **LLM when connection is ready**, else deterministic fallback. **Claims** from profile + job identity + approved facts (`src/lib/ai/allowlist.ts`); **vocab** from `buildJobSpec`. Briefing stays claim-grounded. |

The approved Fit-to-CV route uses prompt v6 with the shared CV-writing policy v1 and the bundled model’s versioned CV voice/layout guide in the system message. Candidate, posting, employer briefing and caller-provided template names remain JSON data. Do not elevate uploaded template prose or duplicate the Markdown guide in the user payload. Only candidate history supplies the CV allowlist and section-level grounding; employer facts and posting vocabulary guide relevance separately. Experience is rendered from the source-owned fitted draft. V6 advertises only canonical content and offered section IDs. Education, leadership, languages and links retain complete source records; skills can reorder or select literal fitted lines while retaining required skills and listed language levels. Invalid or duplicate sections never enter the delivered document. Summary prose is separately audited. The legacy v2 prompt remains available for historical cassette replay. See [the writing pilot](../plan/CV_WRITING_PILOT.md) for the scripted export controls and pending live comparison.

CV claim checks compare recognized role headings with the profile draft. If a drafted accomplishment appears under a matching heading for a different role, Intro removes the misplaced copy and warns about the attribution. When claim checks remove every bullet in an experience or leadership section, Intro restores the original section if the profile draft has bullets.

Letter drafting and rewriting check percentages against named profile employers. When a sentence names one known employer and cites a percentage from the profile, the percentage must appear under that employer in the work or leadership history. Company names with accented letters are matched as complete words.

The letter response accepts only a `paragraphs` array with one to eight non-empty strings, each at most 1,200 characters. Intro validates the response before applying the model's target paragraph count and checking claims. Wrong shapes can be repaired once within the same 45-second tailoring budget. If the response is still unusable, the deterministic draft is returned with the existing AI fallback status.

In assisted cover letters, a stored company briefing guides the writing but is not evidence for claims. Use approved employer facts for employer-specific details. When Intro recognizes a first-person achievement, its years and supported numeric formats must appear in the profile, not only in employer facts. This check does not establish full factual equivalence or handle every way of phrasing an achievement.

When a generated letter paragraph fails grounding, Intro keeps sentences that it can verify independently against candidate history. It reports rejected sentences and uses the deterministic paragraph when none of the sentences can be kept.

The Brazilian formal model uses job requirements and keywords to select a proof paragraph from the profile. It gives priority to the closest matching accomplishment and can include a second example with a measured result from relevant experience. Each example keeps its original employer. The renderer converts recognized action verbs to first person and preserves the rest of each statement.

**CV / letter Markdown contracts:** curated models have `templates/{cv|letter}/<id>/v1/INSTRUCTION.md` (locked schema in `templates/SCHEMA.md`). `resolveInstruction` loads the file; tailor steps receive `templateInstruction` (Markdown body) and `templateGuidance` (bullets from `## Rules`, else TS `guidance[]`). Visual chrome (`density`, `headingStyle`) stays in HTML assembly — not in the Markdown.

**JobSpec (posting overlap):** content contract is `{ keywords, mustHave, excerpt }` — derived by `buildJobSpec(job)` (`src/lib/job/job-spec.ts`) from `JobTarget.rawText` (accent-folded keywords, PT/EN stopwords, ~1000-char excerpt). Persist an editable copy on `Application.jobSpec` with `edited` + `sourceHash` (FNV-1a of `job.rawText`). `resolvePromptJobSpec` prefers that stored spec when it is current or user-edited; otherwise it re-derives. `POST /api/job/spec` (`extract_job_spec`) optionally refines with Valibot + one repair and returns `status{source,code,warnings}` like E-F2a. Envelope also reports `role` / `company` / `language` from the posting — those stay on `JobTarget` / `Application.lang`, not on the persisted spec. `tailor_cv`, `tailor_letter`, and `revise_in_place` receive `jobSpec` **beside** `templateInstruction`. Use JobSpec for overlap; never treat `mustHave` as a candidate fact; do not put JobSpec in `INSTRUCTION.md`. Grounding splits **claims** (profile + job title/company/location + approved facts + briefing) from **vocab** (`jobSpec.keywords` / `mustHave` / excerpt tokens): JD wording may appear when employers, dates, and metrics stay on the claim list. CV/letter keep prior section or paragraph content instead of omitting a failed rewrite.

**Scoped revision v3:** The desk submits `clarify` or `shorten` as an application-controlled action. Older callers may omit it for the legacy rewrite. Unsupported actions do not reach a provider. The same single-passage and grounding checks apply, and Shorten must return fewer characters than the original before the API or editor offers it for review. This does not establish complete factual equivalence; the proposal still requires user review.

**Letter models:** reference-backed shapes in `src/lib/domain/letter-template.ts` (`harvard-mcs`, `stanford-career`, `oxford-traditional`, `br-formal`, `stanford-email`, `europass-motivation`). Each has `slots`, `length`, salutation/close, `targetParagraphs`, `guidance[]`, and a cited `source`. See `docs/models/letter-models.md`. Deterministic build and `tailorLetter` consume `Application.letterTemplateId`.

**Company briefing v2:** Give the model up to 20 approved company claims (maximum 600 characters each), each with a request-local `company_fact:N` reference. The role and company name guide ranking; the profile, unreviewed facts, and general application notes are not sent in this step. Accept 1–4 distinct references only if all refer to that request’s approved claims. Intro builds the summary and themes itself, and stores selected source fact IDs on the assisted briefing. On an invalid reply, cancellation, or provider error, use the deterministic briefing from approved facts without retrying. When generating a CV or letter, reuse a saved assisted selection only if the posting, language, prompt version, provider/model configuration, and eligible approved source facts match. Intro reconstructs the prose from the current fact IDs rather than reusing saved prose. Old records remain readable and are rebuilt on generation. Provider errors and deterministic fallback results are not reused as an assisted selection. The fingerprint excludes credentials.

| Trusted app configuration                              | Untrusted inputs                                             | Typed result                                       | Permitted state transition                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Reference namespace, caps, deadline, fallback renderer | Company and role labels, approved claim text, provider reply | Exact object containing only in-request `factRefs` | Build a briefing from selected claims, or keep the deterministic briefing; never change fact approvals |

**Domain:** `CompanyBriefing` on `Application` (`summary`, `themes`, optional `toneNotes`, `via`). Cleared when company facts change; rebuilt on next generate.

---

## Guardrails (factual steps)

- **PRODUCT_PREFACE** — Intro’s goal and complementary pipeline
- **ANTI-HALLUCINATION** — only allowlist + provided JSON fields
- **TONE** — formal professional language; no slang/hype/emoji
- Prefer omit / `needs_user_input` over guessing
- When `companyBriefing` is present, do not contradict it with new claims

---

## Adding a step

1. Create `src/lib/ai/prompts/<step>.ts` exporting a `PromptModule`.
2. Register it in `builder.ts` `REGISTRY`.
3. Call `buildPrompt('<step>', context)` from the use case.
4. Keep validators in code — prompts alone are not anti-hallucination.
