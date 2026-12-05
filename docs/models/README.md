# CV / resume models (reference)

Local PDFs and exports are **structure references** for Intro’s curated templates. We map **section order, density, heading style, layout variants, and editorial `guidance`** — not sample person content.

**Machine contracts** (what generate reads) live under [`../../templates/`](../../templates/) — see [`../../templates/SCHEMA.md`](../../templates/SCHEMA.md). Distill into `INSTRUCTION.md`; do not dump these PDFs into prompts.

## Files in this folder

| File                                             | Maps to template id | Source                                          |
| ------------------------------------------------ | ------------------- | ----------------------------------------------- |
| `Harvard-College-CS-Resume-Example.pdf`          | `harvard-college`   | Harvard College MCS / OCS career materials      |
| `Stanford-Resume-and-Cover-Letter-Examples.pdf`  | `stanford-career`   | Stanford Career Education (BEAM / CDC)          |
| `Europass-CV-Instructions-EN.pdf`                | `europass`          | EU Europass CV instructions                     |
| `BR-Curriculo-Estrategico.md` (+ `*-Modelo.txt`) | `br-estrategico`    | Modelo de Currículo Estratégico (BR Google Doc) |

**Oxford Traditional** (`oxford-traditional`) has **no local PDF**: Careers Service downloads returned HTTP 403 from this environment. Cite the public guidance instead: [careers.ox.ac.uk/cvs](https://www.careers.ox.ac.uk/cvs).

**Yale OCS** (`yale-ocs`) has **no local PDF**: structure is drawn from public Yale Office of Career Strategy resume guidance — [ocs.yale.edu](https://ocs.yale.edu/).

Harvard CDN sample URLs checked during research returned 404; the user-supplied MCS PDF above is the local reference.

## Copyright honesty

- **Harvard** materials are typically **copyright reserved**. The PDF here is for **local layout / section-order study only**. Intro must **not** redistribute the sample candidate’s text, employers, or metrics as product defaults or fixtures shown to end users.
- **Stanford**, **Oxford**, **Yale**, **Europass**, and **BR** guidance remain the property of their respective owners. We implement **inspired** section ordering and labels; we do not claim official affiliation or ship their sample CVs verbatim.
- Generated CVs in Intro use **only the user’s Profile facts** (plus job-keyword reordering of existing bullets). No invented employers, dates, titles, or metrics.

## Template → structure (summary)

| Template id          | Section order (high level)                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `harvard-college`    | Education → Experience → Leadership (optional) → Skills                                    |
| `stanford-career`    | Objective (optional) → Education → Experience → Skills                                     |
| `oxford-traditional` | Education → Experience → Positions of responsibility → Skills / languages (airier spacing) |
| `europass`           | Work experience → Education and training → Languages → Personal skills                     |
| `br-estrategico`     | Summary → Experience (employer → location → title) → Education → Skills (categorized)      |
| `yale-ocs`           | Experience → Education → Skills → Leadership & Activities                                  |
| `blank`              | User-defined order                                                                         |

## First-release layout references

Compare Harvard College with Harvard MCS on US Letter, and Currículo Estratégico with Carta Formal on A4. Use original synthetic content for both pairs. The Harvard CV reference places role and education dates along a right edge shared across entries. Intro's CV DOCX uses a right-aligned tab at the paper's text margin for date fields that the template places beside a heading. The Brazilian strategic CV puts dates on their own line after the role title.

CV achievement bullets export as editable DOCX list items with a hanging indent. Wrapped lines in an achievement align with its text.

The built-app [generation](../../e2e/generate-export.spec.ts) and [reference layout](../../e2e/reference-layouts.spec.ts) tests cover edited and reopened PDF/DOCX exports for the curated CV and letter models. The latter also checks a customized Blank CV, the older `concise` ID for Stanford Email, and that an uploaded DOCX model contributes section order without copying sample text into either export. These are synthetic browser checks, not Word, LibreOffice, or native WebView acceptance.

## Cover letter models

See [`letter-models.md`](./letter-models.md). Reference-backed letter shapes (Harvard MCS, Stanford CDC paper + online, Oxford Careers, BR 4-part carta, Europass motivation) with slots + guidance — same copyright honesty as CV models.

## Gallery references

Gallery cards keep the publisher's guidance link. When an original reference PDF
is available on a publisher's site, the card includes a separate PDF link that
users can open and save. The app does not copy or bundle the third-party PDFs.
Gallery cover letters use original, fictional copy specific to each model,
separate from the generation prompts and the person's own draft.
