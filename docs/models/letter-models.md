# Cover letter models

Intro’s letter models mirror CV templates but stay lighter: **slot order + length + salutation/close + editorial `guidance`**. Each model is **grounded in a real career-service (or BR market) reference** — we map structure and writing rules, not sample person content.

## Models ↔ references

| Id                    | Name                | Primary reference                                                                                                      | Local / URL                                                                                                                                                     |
| --------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `harvard-mcs`         | Harvard MCS         | Harvard FAS MCS cover-letter tips (opening → middle proof → closing; ≤1 page; no flowery language)                     | [MCS resume & letter tips](https://careerservices.fas.harvard.edu/resources/create-a-strong-resume/) (cover letter section). Companion to CV `harvard-college`. |
| `stanford-career`     | Stanford Career     | Stanford CDC “COVER LETTERS”: opening / second (qualifications & fit) / third (plan of action)                         | [`Stanford-Resume-and-Cover-Letter-Examples.pdf`](./Stanford-Resume-and-Cover-Letter-Examples.pdf) pp. ~46–48. Companion to CV `stanford-career`.               |
| `oxford-traditional`  | Oxford Traditional  | Oxford University Careers Service cover letters (intro → why them → why you → conclusion; Yours faithfully if unnamed) | [careers.ox.ac.uk/cover-letters](https://www.careers.ox.ac.uk/cover-letters). Companion to CV `oxford-traditional`.                                             |
| `br-formal`           | Carta Formal (BR)   | Brazilian four-part letter (opening → fit → value → call to action) with the strategic CV’s tone                       | [prepara.cv — carta](https://www.prepara.cv/blog/carta-de-apresentacao); [`BR-Curriculo-Estrategico.md`](./BR-Curriculo-Estrategico.md).                        |
| `stanford-email`      | Stanford Email      | Stanford CDC “Cover Letters Online” (~half length; how found / what you offer / keywords)                              | Same Stanford PDF, “COVER LETTERS ONLINE” tip block.                                                                                                            |
| `europass-motivation` | Europass Motivation | Europass motivation-letter guidance (why role → skills/proof → clear close; companion to CV `europass`)                | [europass.europa.eu](https://europass.europa.eu/en). No local PDF — structure from public Europass cover/motivation guidance.                                   |

**Legacy ids** (still resolve): `us-classic` → `harvard-mcs`, `concise` → `stanford-email`.

The sign-off and typed name are separate lines of the same paragraph. PDF, print, and DOCX keep them together at page breaks.

PDF, print, and DOCX use the saved model's length to set name and body type size, body line spacing, and the gap after body paragraphs. DOCX treats the line spacing as a minimum so taller text can fit.

## Copyright honesty

Same rule as CV models: references are for **structure and editorial guidance only**. Do not ship sample candidate narrative, employers, or metrics from Harvard/Stanford/Oxford materials as product defaults. Generated letters use **only** the user’s Profile + approved company facts (+ job keywords).

## Code

`src/lib/domain/letter-template.ts` · `LetterTemplatePicker` · `buildLetterDeterministic` / `tailorLetter` via `Application.letterTemplateId`. Markdown contracts: `templates/letter/<id>/v1/INSTRUCTION.md` ([SCHEMA.md](../../templates/SCHEMA.md)).
