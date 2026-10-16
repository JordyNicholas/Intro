# Template instruction schema (locked)

**Status:** Locked for all curated CV and letter models.  
**Owner decision (Jordy):** one Markdown contract shape for Harvard / Oxford / Yale / Princeton / Cambridge + BR + existing curated templates. Only section **content** differs. JobSpec is derived in code (`src/lib/job/job-spec.ts`) and passed to tailor prompts beside `templateInstruction` — **do not put JobSpec in this Markdown**. Claim vs vocab grounding lives in tailor code (`src/lib/ai/allowlist.ts`). Wizard-default fallback remains **on hold**.

PDF / human sources live under [`docs/models/`](../docs/models/). Markdown here is the **machine contract** fed to generate. Distill editorial rules; do not dump PDFs. Visual chrome (margins, type scale, CSS) stays in code (`src/lib/export/doc-chrome.ts`, `src/lib/export/paper.ts`). Optional `themeHints` may name those chrome keys — never CSS.

## Path

```text
templates/{cv|letter}/<id>/v1/INSTRUCTION.md
```

- `{cv|letter}` is the artifact kind.
- `<id>` matches the curated template id (`harvard-college`, `br-formal`, …).
- `v1` is the contract version folder (bump only with a schema change).

Blank and uploaded models have **no** file; generate keeps using `guidance[]` on the TS template.

## File shape

YAML frontmatter + Markdown body. Every file uses the **same** keys and the **same** H2 headings, in this order.

### Frontmatter (required keys)

| Key           | Type              | Notes                                                                          |
| ------------- | ----------------- | ------------------------------------------------------------------------------ |
| `id`          | string            | Must match the folder name                                                     |
| `kind`        | `cv` \| `letter`  | Must match the `{cv\|letter}` path segment                                     |
| `name`        | string            | Display name                                                                   |
| `version`     | `v1`              | Must match the version folder                                                  |
| `lang`        | `en` \| `pt`      | Default linguajar of this contract (application `lang` still wins at generate) |
| `status`      | `ready` \| `stub` | `stub` = grounded only in Intro `guidance[]` + documented URL; no local PDF    |
| `source`      | object            | `name`, `org`, `url`, `notes`; optional `referenceFile`                        |
| `companionId` | string?           | Sibling CV or letter id when one exists                                        |
| `themeHints`  | object?           | Chrome **hints** only — see below                                              |

`themeHints` (all optional): `paper` (`a4` \| `letter`), `density` (`air` \| `balanced` \| `compact`), `headingStyle` (`ruled` \| `plain` \| `accent`), `layout` (`us-classic` \| `uk-education` \| `europass` \| `br-strategic`), `letterLength` (`standard` \| `concise` \| `brief`). These hint the interactive/export layer; they are **not** CSS and must not appear in the Markdown body as style rules.

### Body headings (required, this order)

1. `## Voice / language` — linguajar: formality, person, what to avoid, language lock.
2. `## CV layout & formatting` — editorial structure (section order, bullets, density of prose). **Not CSS.** Letter contracts still include this heading as companion notes so every file has the same shape.
3. `## Cover-letter layout & formatting` — paragraph recipe, length, salutation/close spirit. CV contracts still include this heading as companion notes.
4. `## Exemplars` — 1–2 short **anonymous** good/bad snippets (placeholders like `[role]`, `[metric from allowlist]`). Never real names, employers, or personal career facts.
5. `## Rules` — short bullets the loader copies into `templateGuidance` so existing tailor prompts keep working if the full body is unused.

Do not add extra H2s. Lists and bold inside a section are fine.

## Token budget

Cap the Markdown **body** (after frontmatter) at about **2500 tokens** (~10 000 characters). Distill. If a source PDF is long, keep only rules the model must follow.

## Loader contract

`resolveInstruction(kind, id)` loads `templates/{kind}/{id}/v1/INSTRUCTION.md` when present.

| Prompt field          | Source                                                  |
| --------------------- | ------------------------------------------------------- |
| `templateInstruction` | Markdown body (headings 1–5)                            |
| `templateGuidance`    | Bullets under `## Rules`, else existing TS `guidance[]` |

Generate must not invent institutional rules when `status: stub` or when no file exists.

## Batch status

| Id                    | Kind   | Status    | Grounding                                                                                      |
| --------------------- | ------ | --------- | ---------------------------------------------------------------------------------------------- |
| `br-estrategico`      | CV     | **ready** | `docs/models/BR-Curriculo-Estrategico.md` + TS `guidance[]`                                    |
| `br-formal`           | letter | **ready** | BR 4-part carta + Currículo Estratégico tone                                                   |
| `harvard-college`     | CV     | **ready** | Local MCS PDF (structure only) + TS `guidance[]`                                               |
| `harvard-mcs`         | letter | **ready** | MCS public letter tips + TS `guidance[]` (no sample letter PDF)                                |
| `stanford-career`     | CV     | **ready** | Local CDC PDF pp. 27–28 + TS `guidance[]`                                                      |
| `stanford-career`     | letter | **ready** | Local CDC PDF COVER LETTERS pages + TS `guidance[]`                                            |
| `europass`            | CV     | **ready** | Local Europass instructions PDF + TS `guidance[]`                                              |
| `europass-motivation` | letter | **ready** | Europass motivation guidance URL + TS `guidance[]` (no local letter PDF)                       |
| `oxford-traditional`  | CV     | **stub**  | TS `guidance[]` + [careers.ox.ac.uk/cvs](https://www.careers.ox.ac.uk/cvs)                     |
| `oxford-traditional`  | letter | **stub**  | TS `guidance[]` + [careers.ox.ac.uk/cover-letters](https://www.careers.ox.ac.uk/cover-letters) |
| `yale-ocs`            | CV     | **stub**  | TS `guidance[]` + [ocs.yale.edu](https://ocs.yale.edu/)                                        |

### Next batch / needs source

Do **not** invent institutional rules for these until a local PDF or a documented public page is distilled:

| Id / target               | Why waiting                                                          |
| ------------------------- | -------------------------------------------------------------------- |
| `stanford-email` (letter) | Same Stanford PDF (“Cover Letters Online”) — not in this pilot batch |
| Princeton (CV / letter)   | Not a curated Intro model; no local source                           |
| Cambridge (CV / letter)   | Not a curated Intro model; no local source                           |
| Yale letter               | No letter model in `letter-template.ts`                              |
| Deeper Oxford / Yale      | No local PDF (Oxford downloads 403 from this environment)            |

## Copyright honesty

References are structure and editorial rules only. Do **not** redistribute Harvard / Stanford / Oxford / Yale / Europass sample candidate narrative, employers, or metrics as product defaults. Generated documents use only the user’s Profile + approved company facts (+ job keywords).

## Out of scope (this track)

- Putting JobSpec (keywords / mustHave / excerpt) in `INSTRUCTION.md` — that lives in `src/lib/job/job-spec.ts` and tailor prompt JSON
- Wizard-default fallback rewrite
- Pixel-perfect PDF clones (permanent skip)
- Putting CSS or TipTap HTML in `INSTRUCTION.md`
- Inventing Princeton / Cambridge / other career-service rules without a source
