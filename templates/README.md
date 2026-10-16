# Curated template contracts

Markdown **machine contracts** for Intro’s CV and letter models. Human PDF/MD sources stay in [`docs/models/`](../docs/models/). Chrome stays in code.

Read [`SCHEMA.md`](./SCHEMA.md) before adding or editing a file. The schema is locked: same YAML keys and the same five H2 headings for every model.

```text
templates/{cv|letter}/<id>/v1/INSTRUCTION.md
```

## What generate uses

`resolveInstruction(kind, id)` (see `src/lib/templates/`) loads the file when it exists:

- **`templateInstruction`** — Markdown body (voice, layout rules, exemplars, rules)
- **`templateGuidance`** — bullets under `## Rules`, falling back to TS `guidance[]`

Visual layout (paper size, margins, heading rules, CSS) is **not** specified here. Optional `themeHints` in frontmatter may name chrome keys already implemented in `doc-chrome.ts` / `paper.ts`.

## First batch (this PR)

| Path                            | Status                              |
| ------------------------------- | ----------------------------------- |
| `cv/br-estrategico/v1`          | ready                               |
| `letter/br-formal/v1`           | ready                               |
| `cv/harvard-college/v1`         | ready                               |
| `letter/harvard-mcs/v1`         | ready                               |
| `cv/stanford-career/v1`         | ready                               |
| `letter/stanford-career/v1`     | ready                               |
| `cv/europass/v1`                | ready                               |
| `letter/europass-motivation/v1` | ready                               |
| `cv/oxford-traditional/v1`      | stub (TS `guidance[]` + public URL) |
| `letter/oxford-traditional/v1`  | stub                                |
| `cv/yale-ocs/v1`                | stub                                |

## Next batch / needs source

- `stanford-email` (letter) — local Stanford PDF has the “Cover Letters Online” block; not distilled here
- **Princeton** and **Cambridge** — not curated models; no local source — do not invent
- Yale cover letter — no letter model yet
- Richer Oxford / Yale — need a local PDF or a longer public-page distill

JobSpec is derived in application code (`src/lib/job/job-spec.ts`) and passed to tailor prompts beside `templateInstruction`. Do not add a JobSpec heading here. Claim vs vocab grounding is in tailor code, not this Markdown. Wizard-default fallback remains on hold.

## Copyright

Do not copy sample candidate text from Harvard, Stanford, or other career-service PDFs into these files. Exemplars must be anonymous placeholders. Do not invent career facts about real people.
