# Cover letter models

Intro’s letter models mirror CV templates but stay lighter: **slot order + length + salutation/close + editorial `guidance`** — no visual density/heading chrome.

| Id | Name | Length | Notes |
| --- | --- | --- | --- |
| `us-classic` | US Classic | standard | Default. Formal US one-page body. |
| `uk-traditional` | UK Traditional | standard | Sir/Madam, education earlier, Yours faithfully. |
| `br-formal` | Carta Formal (BR) | standard | PT-first formal narrative. |
| `concise` | Concise | concise | 3–4 short paragraphs / email wrap. |

**Code:** `src/lib/domain/letter-template.ts` · picker · `buildLetterDeterministic` / `tailorLetter` via `Application.letterTemplateId`.
