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
  notes: Pitch summary; impact bullets (Ação + Tech + Métrica); categorized Habilidades. Distilled from docs/models/BR-Curriculo-Estrategico.md — not a dump of the Google Doc.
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
3. **Experiência** — per role, this order: company → location/work mode → title → dates → 3–5 impact bullets. Formula when the allowlist supports it: **Ação + Tecnologia/Contexto + Métrica**. Drop day-to-day task lists. Do not invent percentages.
4. **Educação** — institution, course, dates. Discipline/keyword bullets only if the draft is junior **and** those keywords are already in the profile. Keep education short when experience is strong.
5. **Habilidades** — categorized lines (`Linguagens: …`, `Frameworks: …`, `Cloud & Infra: …`). Align emphasis to job keywords; do not dump an unsorted bag. Languages as a category only at intermediate+ if present.
6. Omit empty sections. Do not add Objective, References, or photo blocks.

## Cover-letter layout & formatting

Companion letter: `br-formal`. This contract is CV-primary. Do not paste letter paragraphs into the CV. If both artifacts are generated, keep the CV scannable and leave “why this company” and CTA for the carta.

## Exemplars

Anonymous placeholders only — never copy personal metrics from the source doc.

- **Bad (resumo):** “Sou muito esforçado e busco uma oportunidade na área de tecnologia.”
- **Good (resumo):** “Profissional com [N] anos de experiência atuando com [stack do allowlist]. Destaque no desenvolvimento de [tipo de solução], com impacto [métrica já presente no allowlist].”
- **Bad (experiência):** “Fazia manutenção de código e apoiava o time.”
- **Good (experiência):** “Desenvolvi [componente] utilizando [ferramenta do allowlist], reduzindo [tempo/volume] em [métrica do allowlist].”

## Rules

- Resumo: pitch curto (anos de experiência + foco/stack + maior conquista) — never “sou esforçado / busco oportunidade”.
- Experiência bullets: prefer Impacto = Ação + Tecnologia/Contexto + Métrica when those facts exist; do not invent metrics.
- Preserve empresa → local → cargo ordering in experience bodies when present in the draft.
- Habilidades: keep or tighten categorized lines; align emphasis to the job keywords.
- Educação: short; discipline keywords OK if junior and present in the draft — no long narrative if senior.
