# JobSpec and job-fit reassessment after the template instruction schema

**Status:** Historical engineering plan

**Baseline:** `main` at `5a4cd0b`, the merge of [PR #65](https://github.com/JordyNicholas/Intro/pull/65)

**Scope:** Assess job-fit work after the template instruction contract. Keep career facts grounded and preserve the Markdown schema during the JobSpec track.

**References:** [Current roadmap](../docs/ROADMAP.md) · [Original reassessment](https://github.com/JordyNicholas/Intro/blob/4d7c7c162ccffa3974ee5221b192420a27fe8525/artifacts/intro-jobspec-plan-reeval.md)

The findings below describe the 5a4cd0b baseline. Use the current roadmap and source for implementation status.

## 0. Earlier plan

The preceding quality plan held three tracks: a minimal JobSpec with Portuguese stopwords, must-have requirements, and an excerpt; grounding that preserved existing experience and allowed relevant job vocabulary; and better deterministic fallback and wizard defaults. The schema and roadmap held these tracks while PR #65 landed.

## 1. What changed with PR #65

The template contract uses `templates/{cv|letter}/<id>/v1/INSTRUCTION.md`. Its five sections cover voice, CV layout, cover-letter layout, exemplars, and rules. `resolveInstruction` provides the body as `templateInstruction` and the Rules bullets as `templateGuidance`, with TypeScript guidance as a fallback. Tailor CV, tailor letter, and revise use these fields. The body cap is about 2,500 tokens or 10,000 characters. Blank, uploaded, and `stanford-email` models keep their existing paths.

The PR delivered editorial guidance. JobTarget, keyword extraction, grounding, deterministic builders, and wizard defaults retained their old behavior. A template defines how to write and an application defines the target role. Keep a short derived `JobSpec` adjacent to `templateInstruction` in the context, given the existing size of draft text, guidance, and briefing. Do not pass the full posting to tailor.

## 2. Findings at the baseline

### Job vocabulary

`extractJobFromText` in `src/lib/job/extract.ts` populated JobTarget and selected the top 12 keywords using a short EN/PT stop list and ASCII-oriented splitting. On a synthetic Brazilian Portuguese backend vacancy, the list favored `com`, `experi`, `ncia`, and generic site text over Java, Spring, REST, SQL, Kafka, and Kubernetes. The briefing already used accent folding and a richer stop list. Assisted job extraction applied substring and token checks to the raw posting.

Tailor and revise got a relationship object with name, headline, role, employer, and keywords, plus the company briefing, allowlist, template guidance, and draft text. There was no structured must-have list or excerpt. The deterministic CV emphasized bullets and skills using those same limited keywords.

### Grounding and draft loss

The old `textLooksGrounded` accepted a known phrase or sufficient word overlap on longer prose and used ASCII-oriented tokenization. It was permissive with an empty allowlist. Benign job-specific wording could therefore fail grounding. The CV dropped rejected sections, including experience, even when enough other sections passed for the result to look successful. Letters fell back when too few paragraphs remained. Revise kept the original text on failure.

Job vocabulary belongs in its own source class. A requirement can guide emphasis while claims about experience, employers, dates, or metrics still need candidate evidence. Preserve the deterministic section or paragraph when its rewrite fails. Retain the existing cover-letter filter for third-person résumé bullets.

### Deterministic fallback and defaults

Manual and failed-provider cases generated from TypeScript builders and exposed fallback notices. Their quality was still limited by keyword extraction. At the time, the wizard defaulted to letter only with Harvard CV and letter templates, and its language considered persisted choices, Portuguese template hints, and studio preferences. Localized template suggestions were a separate product decision. Manual mode remained a complete path.

## 3. Decisions for the proposed work

| Keep                                                  | Revise                                                                                                                | Out of scope for this track                                                                       |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Derive a minimal JobSpec from the posting.            | Use explicit `keywords`, `mustHave`, and a short `excerpt` beside the Markdown contract.                              | Adding job requirements or headings to template instructions.                                     |
| Fold Portuguese accents and use a relevant stop list. | Extract requirements from marked sections and meaningful bullets.                                                     | Passing the entire posting into tailor.                                                           |
| Preserve profile claims and existing experience.      | Keep distinct sources for candidate claims and job vocabulary. Preserve original sections and paragraphs on fallback. | Accepting posting requirements as candidate accomplishments.                                      |
| Keep Manual generation complete.                      | Prioritize deterministic overlap with requirements and relevant keywords.                                             | A new template catalog, copying sample candidates, or changing wizard defaults in the JobSpec PR. |

## 4. Proposed slices

### Slice A — JobSpec derivation and prompt wiring (small)

Create a pure `buildJobSpec(job: JobTarget): JobSpec` for extraction, tailoring, revise, and deterministic CV emphasis. Derive the object on demand in the first PR. Shape:

```ts
type JobSpec = {
	keywords: string[];
	mustHave: string[];
	excerpt: string;
};
```

- Use folded terms, an expanded stop list, and roughly twelve keywords. Suppress site and vacancy boilerplate.
- Look for requirements or desirable-skill headings in English and Portuguese, for example `Requirements`, `Must have`, `Nice to have`, `Requisitos`, `Você precisa`, and `Desejável`. Fall back to compact skill-like bullets and target four to eight entries where supported by the posting.
- Take a short useful excerpt, roughly 800–1,200 characters, with word-boundary clipping and page chrome removed.
- Feed the three fields to CV, letter, and revise beside the template instructions. Keep the documented roles of posting vocabulary and template editorial guidance.
- Exercise both English and Portuguese fixtures, preserve the template tests, and keep deterministic generation available.

### Slice B — Grounding and preservation (medium)

Use Slice A’s bounded vocabulary. Keep candidate and approved company evidence in their respective claim contexts, and use job terms for overlap. Fold Portuguese text where appropriate. Preserve the original profile section or letter paragraph when a model rewrite fails. Use a complete deterministic draft when the remaining model result cannot satisfy the document’s minimum structure.

Check a grounded rewrite that uses meaningful job vocabulary and a rejected invented employer, date, or metric. A profile with two jobs must retain experience when a proposed rewrite fails review. Document claims must remain grounded regardless of template exemplars.

### Slice C — Wizard defaults and fallback polish (small, optional)

Consider suggesting the Brazilian pair for a Portuguese application when the user has saved no preference. Keep the letter-only baseline unless the owner chooses a different default. The deterministic draft can benefit from Slice A before defaults change. The next batch of curated instructions remained source-gated and independent.

## 5. Recommendation at the baseline

Start with Slice A. PR #65 already supplied template voice and structure. JobSpec gives the next grounding slice a bounded vocabulary and improves deterministic emphasis. Choosing new defaults or templates first would leave the identified overlap failures in place.

## 6. Slice A acceptance proposed at the baseline

1. A synthetic Portuguese posting yields actual job terms, one to eight observed requirements, and a nonempty excerpt of about 1,200 characters or less, clipped at a word boundary. Exclude boilerplate such as “this button displays” and broken keyword fragments such as `ncia`.
2. An equivalent English example yields meaningful requirements and keywords.
3. All three prompt contexts include JobSpec and keep the template instruction when available.
4. Deterministic emphasis can promote a supported requirement even if the old keyword list missed it.
5. Claim checks retain their current behavior and reject invented employers. Manual generation still produces a document.
6. Update the prompt factory and roadmap documentation with the same PR. Use synthetic fixtures and preserve the template contract tests.

The first PR excluded grounding changes, wizard defaults, JobSpec persistence, and new template instructions. The suggested manual verification compared the ready-provider and Manual paths. Live provider calls stayed outside routine CI.

## 7. Decision requested at the time

Proceed with Slice A, then start Slice B against the resulting bounded job vocabulary. A defaults-only effort belonged to Slice C. See the current roadmap for the status of these proposals.
