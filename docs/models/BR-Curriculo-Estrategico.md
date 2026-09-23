# Modelo de Currículo Estratégico (Brasil)

**Source:** [Google Doc — Modelo de Currículo Estratégico](https://docs.google.com/document/d/16YWtZncwzjhWPyFdQ3KCyoijns4F0KcD528PRNlDPjU/mobilebasic)  
**Local export:** `BR-Curriculo-Estrategico-Modelo.txt`  
**Market:** Brazilian tech / professional applications (pt-BR first)  
**Intro template id:** `br-estrategico`

## Structure Intro encodes

1. **Cabeçalho** — Nome · título de atuação (headline) · contatos em uma linha (`•`)
2. **Resumo estratégico** — pitch curto: anos de experiência + stack/foco + maior conquista (não biografia)
3. **Experiência** — por cargo, nesta ordem:
   - Nome da empresa
   - Local / modelo (Remoto, cidade)
   - Título
   - Período (`MM/AAAA – Presente`)
   - 3–5 bullets de **impacto**: Ação + Tecnologia/Contexto + Métrica
4. **Educação** — instituição, curso, período; disciplinas/keywords em bullets quando a experiência é curta (ATS)
5. **Habilidades** — **categorizadas** (Linguagens, Frameworks, Banco de Dados, Cloud & Infra, Testes, Idiomas…)

## Recruiter rules (from the model)

| Section     | Do                               | Don't                                 |
| ----------- | -------------------------------- | ------------------------------------- |
| Resumo      | Pitch: anos + foco + conquista   | “Sou esforçado e busco oportunidade…” |
| Experiência | Resultado com métrica            | Lista de tarefas do dia a dia         |
| Educação    | Keywords de disciplina se júnior | Texto longo se sênior                 |
| Habilidades | Categorias alinhadas à vaga      | Lista bagunçada / idiomas básicos     |

## Intro mapping

| Model element                         | Profile / builder                                     |
| ------------------------------------- | ----------------------------------------------------- |
| Nome / título / contatos              | `identity.fullName`, `headline`, email/phone/location |
| Resumo estratégico                    | `summary`                                             |
| Experiência (empresa → local → cargo) | `experience[]` with `layout: br-strategic`            |
| Educação (instituição → curso)        | `education[]`                                         |
| Habilidades por categoria             | `skills[]` as `"Categoria: a, b"` lines               |

Product definition: `src/lib/domain/template.ts` (`br-estrategico`, including `guidance[]` for tailor). Builder: `src/lib/cv/build.ts`.
