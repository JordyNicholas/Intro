# Strategic CV model for Brazil

**Source:** [Modelo de Currículo Estratégico](https://docs.google.com/document/d/16YWtZncwzjhWPyFdQ3KCyoijns4F0KcD528PRNlDPjU/mobilebasic)

**Local reference:** [Original Portuguese example](./BR-Curriculo-Estrategico-Modelo.txt)

**Market:** Brazilian tech and professional applications, with Brazilian Portuguese as the default language

**Intro template ID:** `br-estrategico`

## Structure Intro encodes

1. **Header** — name, professional headline, and contact details on one line separated by `•`.
2. **Strategic summary** — a short pitch with years of experience, area of focus or stack, and a supported achievement.
3. **Experience** — for each role, show the employer, location or work arrangement, title, and dates in that order (for example, `MM/AAAA – Presente`). Aim for three to five impact bullets using an action, technology or context, and a metric when supported.
4. **Education** — institution, course, and dates. Relevant course keywords in bullets can help when experience is limited.
5. **Skills** — categories such as languages, frameworks, databases, cloud and infrastructure, testing, and spoken languages.

## Recruiter guidance from the model

| Section    | Guidance                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| Summary    | Lead with years, focus, and an achievement. Avoid generic statements about being hardworking or seeking an opportunity. |
| Experience | Show results with supported metrics where available.                                                                    |
| Education  | Use relevant subject keywords for junior applicants. Keep this section brief when experience is stronger.               |
| Skills     | Use categories aligned to the job and include spoken languages at a meaningful proficiency.                             |

## Intro mapping

| Model element                                   | Profile or builder                                          |
| ----------------------------------------------- | ----------------------------------------------------------- |
| Name, headline, and contact details             | `identity.fullName`, `headline`, email, phone, and location |
| Strategic summary                               | `summary`                                                   |
| Experience in employer → location → title order | `experience[]` with `layout: br-strategic`                  |
| Education in institution → course order         | `education[]`                                               |
| Skills by category                              | `skills[]` lines such as `"Categoria: a, b"`                |

See the [template domain model](../../src/lib/domain/template.ts), the [curated templates](../../src/lib/cv/templates.ts), and the [CV builder](../../src/lib/cv/build.ts).
