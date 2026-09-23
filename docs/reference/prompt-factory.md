# Prompt factory — Intro

**Status:** Living  
**Companions:** [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md) · [`ai-connection.md`](./ai-connection.md) · [`ai-integration.md`](./ai-integration.md)

Intro’s product core is **LLM generation grounded in user data**. Prompts are not buried in adapters — each pipeline step owns a module; a factory composes them.

---

## Layout

```text
src/lib/ai/prompts/
  types.ts                 # PromptStep, PromptModule, BuiltPrompt
  guardrails.ts            # CORE_GUARDRAILS (always for factual steps)
  builder.ts               # registry + buildPrompt(step, input)
  connection_test.ts
  ingest_pdf.ts
  ingest_linkedin_url.ts
  ingest_paste.ts
  normalize_profile.ts
  extract_job.ts
  extract_company.ts
  tailor_cv.ts             # wired → generate CV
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

**Factory flow:** look up module → `buildContext(userData)` → system = guardrails? + instructions → user = JSON context → return messages + schema.

---

## Steps & wiring today

| Step | Module | Runtime |
| ---- | ------ | ------- |
| `connection_test` | yes | AI setup test |
| `ingest_*` / `normalize_profile` | yes (prompts ready) | Heuristic parsers still primary; LLM path can adopt later |
| `extract_job` / `extract_company` | yes (prompts ready) | Deterministic extract today; prompts ready for LLM assist |
| `tailor_cv` | yes | `/api/generate/cv` via `tailorCv` |
| `tailor_letter` | yes | `/api/generate/letter` via `tailorLetter` |

Both tailor paths: **LLM when connection is ready**, else deterministic fallback. Allowlist from profile + job + approved facts (`src/lib/ai/allowlist.ts`).

---

## Adding a step

1. Create `src/lib/ai/prompts/<step>.ts` exporting a `PromptModule`.
2. Register it in `builder.ts` `REGISTRY`.
3. Call `buildPrompt('<step>', context)` from the use case.
4. Keep validators in code — prompts alone are not anti-hallucination.
