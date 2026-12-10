---
id: br-estrategico
kind: cv
name: Currículo Estratégico (BR)
version: v1
lang: pt
status: ready
companionId: br-formal
source:
  name: Modelo de Currículo Estratégico
  org: Brazilian recruiter-oriented template (public Google Doc)
  url: https://docs.google.com/document/d/16YWtZncwzjhWPyFdQ3KCyoijns4F0KcD528PRNlDPjU/mobilebasic
  notes: Pitch summary; impact bullets (action + technology + metric), and categorized skills. Distilled from docs/models/BR-Curriculo-Estrategico.md — not a dump of the Google Doc.
  referenceFile: docs/models/BR-Curriculo-Estrategico.md
themeHints:
  paper: a4
  density: balanced
  headingStyle: ruled
  layout: br-strategic
---

## Voice / language

Portuguese (pt-BR) first: clear, recruiter-facing, no clichés. The CV is a **pitch**, not a biography and not a task list. Prefer third-person-free bullets that start with a strong verb. Never write “sou esforçado”, “busco uma oportunidade”, “dinâmico”, or soft self-praise. Match `lang` exactly; do not mix EN and PT. Use only facts in the allowlist — never invent metrics, employers, or titles.

## CV layout & formatting

Editorial rules (not CSS). Honor the BR-strategic role order already used in the builder:

1. Header — name, acting title (headline), contacts on one line.
2. **Resumo** — short pitch: years of experience + focus/stack + largest achievement **when those facts exist**. One or two sentences, not a paragraph essay.
3. **Experiência** — per role, this order: company → location/work mode → title → dates → 3–5 impact bullets. Formula when the allowlist supports it: **Action + technology or context + metric**. Drop day-to-day task lists. Do not invent percentages.
4. **Educação** — institution, course, dates. Discipline/keyword bullets only if the draft is junior **and** those keywords are already in the profile. Keep education short when experience is strong.
5. **Habilidades** — categorized lines (`Linguagens: …`, `Frameworks: …`, `Cloud & Infra: …`). Align emphasis to job keywords; do not dump an unsorted bag. Languages as a category only at intermediate+ if present.
6. Omit empty sections. Do not add Objective, References, or photo blocks.

### Intro length and evidence

Two pages maximum in Intro. Select the most relevant verified content rather than shrinking type or margins. Preserve supported job terms and the original ownership, dates, scale and outcomes of work; never import job-post keywords as candidate claims. If the draft still overflows, suggest a shorter phrasing or lower-priority content for the candidate to review.

Use a short pitch with the strongest supported achievement, not a biography. Keep employer → location → title → dates, prioritize sourced outcomes, and omit low-proficiency languages when not relevant.

## Cover-letter layout & formatting

Companion letter: `br-formal`. This contract is CV-primary. Do not paste letter paragraphs into the CV. If both artifacts are generated, keep the CV scannable and save the reason for applying and the call to action for the letter.

## Exemplars

Anonymous placeholders only — never copy personal metrics from the source doc.

- **Weak summary (PT-BR):** “Sou muito esforçado e busco uma oportunidade na área de tecnologia.”
- **Strong summary (PT-BR):** “Profissional com [N] anos de experiência atuando com [stack do allowlist]. Destaque no desenvolvimento de [tipo de solução], com impacto [métrica já presente no allowlist].”
- **Weak experience bullet (PT-BR):** “Fazia manutenção de código e apoiava o time.”
- **Strong experience bullet (PT-BR):** “Desenvolvi [componente] utilizando [ferramenta do allowlist], reduzindo [tempo/volume] em [métrica do allowlist].”

## Rules

- Keep the summary short. Use years of experience, focus or stack, and the strongest supported achievement. Avoid “sou esforçado” and “busco oportunidade”.
- For experience bullets, use action, technology or context, and a metric when the evidence supports each part.
- Preserve employer → location → title ordering in experience bodies when present in the draft.
- Keep skills in focused categories and emphasize those relevant to the job.
- Keep education brief. Include discipline keywords for junior candidates when the draft supports them.
