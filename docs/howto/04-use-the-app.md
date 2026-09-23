# Use the app

Day-to-day studio flow after [running](./02-run-the-app.md) and [configuring AI](./03-configure-ai.md).

---

## Import your profile

Studio → **Profile**.

1. Upload a PDF/DOCX, paste text, or try a profile URL (URLs often fail — keep a file backup).
2. Optionally enable **AI assist** to normalize structure (still grounded in your source text).
3. Review identity, experience, skills; fill gaps the parser marked.

Your profile is the source of truth for generation.

---

## Choose a CV template

Studio → **Templates**.

- Pick a curated model, customize a blank, or upload a CV to infer section order.
- Preview shows a **John Doe** sample — structure only, not your data.

---

## Create an application

Studio → **Applications** → new.

1. Paste or fetch a **job** description.
2. Optionally research the **company** (site / notes); approve proposed facts.
3. Choose **application language** (EN or PT) — one language for briefing, CV, and letter. Suggested from BR models until you pick.
4. Choose outputs: CV, letter, or both; pick models.
5. On the application page: review facts (shared top), then generate — **CV and letter sit side by side** on wide screens (stacked on mobile).
6. Edit in place and export **DOCX**, **PDF**, or print from each column.

Changing language on the application clears the company briefing; regenerate drafts in the new language.

Company facts start as **proposed**; generation uses **approved** facts (or an explicit approve-all).

See also [generate-quality backlog](../backlog/generate-quality.md) for document-design work still in progress.

---

## Tips for good results

- Prefer a clean PDF/DOCX export of your CV over a scraped LinkedIn page.
- Approve only company claims you believe; reject invented culture fluff.
- Re-run generate after editing the profile or changing the template.
- Manual mode still builds deterministic drafts when you do not want an LLM.

---

## Troubleshooting

| Symptom                    | Try                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| Connection test fails      | Check key, model id, and endpoint; see [ai-integration failures](../reference/ai-integration.md) |
| URL ingest empty           | Paste the page text instead                                                                     |
| Desktop studio won’t start | Ensure port `4317` is free; packaged apps may download Bun on first launch                      |
| Exports look wrong         | Re-generate after fixing profile fields; check print CSS / font embed                           |

---

## Need help?

Maintainer contact is on the root [README](../../README.md#contact--maintainer). Prefer GitHub Issues for bugs so others can find the answer.
