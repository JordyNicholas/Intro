---
id: europass
kind: cv
name: Europass-inspired
version: v1
lang: en
status: ready
companionId: europass-motivation
source:
  name: Europass CV instructions
  org: European Union / Europass
  url: https://europass.europa.eu/en/create-europass-cv
  notes: Section order and brevity rules distilled from the local instructions PDF. Not an official Europass generator; do not ship EU sample CVs.
  referenceFile: docs/models/Europass-CV-Instructions-EN.pdf
themeHints:
  paper: a4
  density: balanced
  headingStyle: accent
  layout: europass
---

## Voice / language

Clear, formal EU/Europass English (or `lang` if PT): short sentences, no hype, no inflation. Employers skim in seconds. Do not overestimate language levels or competences — if a CEFR level is missing, omit it. Match `lang`. Never invent. This is **inspired** by Europass, not an official form.

## CV layout & formatting

Editorial rules (not CSS). Logical order:

1. Personal/header information — name and contact; skip photo, nationality, date of birth, and gender unless the draft already contains them **and** they add value (Intro usually omits them).
2. **Work Experience** first (most recent first) — dates, occupation, main activities/responsibilities, employer. Quantify only with allowlisted figures. Include relevant placements if experience is thin.
3. **Education and Training** — most recent qualification first; exact title, institution, main subjects **if present**. Do not list primary school when a degree exists.
4. **Language Skills** — prominent. Keep CEFR/levels only when already in the draft. Mother tongue vs other languages if that split exists.
5. **Personal Skills** — group related competences (social, organisational, technical, computer) **when the draft allows**. Delete headings with nothing relevant to say. Avoid vague padding (“team spirit” with no context).
6. **Additional Information** — links, publications, certifications already in the draft. “References on request” is enough; do not invent referees.

Two pages are usually enough; do not pad to three. If work experience is still limited, education may lead — only when the draft is clearly early-career. Do not split one role across invented extra jobs. Chrome (boxes, left-column labels) stays in code, not in this file.

### Intro length and evidence

Two pages maximum in Intro. Select the most relevant verified content rather than shrinking type or margins. Preserve supported job terms and the original ownership, dates, scale and outcomes of work; never import job-post keywords as candidate claims. If the draft still overflows, suggest a shorter phrasing or lower-priority content for the candidate to review.

Keep verified CEFR levels. Include relevant links and certifications in Additional Information and omit empty competence groups. Keep related education or work details together when practical.

## Cover-letter layout & formatting

Companion: `europass-motivation`. Keep motivation-letter “why this role” out of the CV. Skills proof on the CV should stay factual lists/bullets, not letter prose.

## Exemplars

- **Bad:** Inflated language level (“C2”) when the draft only says “Spanish”, or a Personal Skills line that is only “team spirit; hard worker.”
- **Good:** “Spanish — B2 (from profile). Computer skills: [tools from allowlist] used in [role].”
- **Bad:** Repeating every old training course including primary school.
- **Good:** One education block with the qualification that supports this application, plus work entries that add weight.

## Rules

- Work experience first, then education and training — clear chronological facts only (education-first only when experience is still limited).
- Languages are prominent: keep CEFR/levels if present in the draft; do not invent levels.
- Personal skills: group related competences when the draft allows; avoid vague soft-skill padding.
- Additional Information only for links/certifications already in the draft.
- Be brief (about two pages of substance); do not artificially inflate the CV.
