# Use the app

Day-to-day studio flow after [running](./02-run-the-app.md) and [configuring AI](./03-configure-ai.md).

---

## Import your profile

Studio → **Profile**.

1. Upload a CV PDF/DOCX, or on the LinkedIn side upload the LinkedIn “Save to PDF” export (its own parser). A profile URL often fails; paste remains the fallback.
2. Optionally enable **AI assist** to clean up fields such as your headline and skills. AI assist leaves your parsed name, email, phone, work history, and education unchanged. Review those records and add any missing entries before using them in an application.
3. Review identity, experience, skills; fill gaps the parser marked.

Your profile is the source of truth for generation.

---

### Profile language

Choose **EN** or **PT** in the top bar before importing. Each language has its
own profile. If Intro detects that your document is in the other language, it
offers to switch and lets you confirm the import separately. If the document
mixes both languages or Intro can’t identify it confidently, choose a
single-language version with readable text. The blocked import does not change
either profile.

If you already had a profile before language separation, you can download the
original from the Profile page. It has not been assigned to either language
automatically.

## Choose a CV template

Studio → **Templates**.

- Pick a curated model, customize a blank, or upload a CV to infer section order.
- Preview shows a **John Doe** sample — structure only, not your data.

---

## Create an application

Studio → **Applications** → new.

1. Paste or fetch a **job** description. The wizard shows where the imported text came from and whether AI assisted. Intro can also read the description from structured data for a single vacancy on the page. If the page takes too long to load, try again or paste the description with the original URL still filled in. A sign-in page or title-only listing is not a usable description. If Intro cannot read the description, paste it for job-specific tailoring.
2. Optionally research the **company** (site / notes); approve proposed facts.
3. Choose **application language** (EN or PT) — one language for briefing, CV, and letter. Suggested from BR models, else from the studio Lang preference in the header.
4. Choose outputs: CV, letter, **fit map**, or a combination; pick models for CV/letter. A map-only application skips the details step and opens straight to the fit map. Job details are below it; there are no CV or letter steps.
5. On the application page:
   - For CVs and letters, review **facts** first. Job fields are context. Notes, the company site, and LinkedIn are separate groups. Approve or reject each claim, then **Continue to generate**. Generate is not on the page until that review is done.
   - If you chose the **fit map**, each posting requirement is **Covered** (with a quote from your profile), **Partial**, or a **Gap**. Gaps point you to edit the profile. An empty posting blocks only the map; a profile with no evidence shows what to fill in instead of a zeroed map. Details: [fit map](../reference/fit-map.md).
   - **Generate** CV and/or letter. On a wide window, the draft sits beside the facts. On a narrower window, one of those panes is on screen at a time.
   - **Edit and export** is the draft pane. An empty editor says the draft will appear there and does not offer a second Generate. After a draft exists, edit in place and export **DOCX**, **PDF**, or print. To use **Clarify** or **Shorten**, select one consistently formatted passage in the draft. Compare the original with the suggestion, then apply or dismiss it. Clarify and Shorten keep recognized written figures and dates from the selected passage. If you move the selection or edit the draft, the suggestion is discarded. An applied rewrite can be undone. Each draft keeps the paper size and layout of the model used to generate it. To apply a different model, select it and regenerate the corresponding draft. A soft **Length** note appears if the CV may run past one page (never auto-truncated). On narrower windows with both outputs enabled, use **CV** or **Cover letter** to show one editor and its export controls at a time. Generating an output selects it there. Switching keeps both drafts. On a wide window, both drafts can share the row after generation.
6. Regenerating asks before replacing the current draft. When a draft exists, changing its model or the application language also asks for confirmation. See [UX conventions](../reference/ux-conventions.md#confirm-before-interrupt).

Above the editor for a generated CV or cover letter, expand **Profile and draft evidence** to compare the posting’s requirements with your profile and the current text. A mention does not prove that you meet a requirement, and a paraphrase may not show as a mention. This check is local and updates when you edit. On a narrow screen, returning from company facts takes you straight back to the selected document if it has a draft.

**Saved on this device** means Intro wrote the current changes to this device, not that optional sync finished. If the save fails, keep the desk open and use **Retry save**. Leaving after a failed save can discard the latest edits.

Changing language on the application clears the company briefing; regenerate drafts in the new language.

Company facts start as **proposed**; generation uses **approved** facts. When AI suggests employer facts from a posting, it keeps the source wording for review. There is no approve-all on the mixed list.

Studio header **Lang** sets the default for profile AI assist and new-application suggestions; it does not override an open application’s language.

Generate-quality track: [generate-quality backlog](../backlog/generate-quality.md).

---

## Tips for good results

- Prefer a clean PDF/DOCX export of your CV, or LinkedIn’s own Save to PDF, over a scraped LinkedIn page.
- Approve only company claims you believe; reject invented culture fluff.
- Re-run generate after editing the profile or changing the template.
- Manual mode still builds deterministic drafts when you do not want an LLM. Stanford Email can use one short, relevant accomplishment from your work history. If none fits, it keeps the short work or education introduction. The Brazilian formal letter can use up to two relevant accomplishments. Keep each accomplishment under its original employer in the profile.

---

## Troubleshooting

| Symptom                    | Try                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| Connection test fails      | Check key, model id, and endpoint; see [ai-integration failures](../reference/ai-integration.md) |
| URL ingest empty           | Paste the page text instead                                                                      |
| Desktop studio won’t start | Ensure port `4317` is free; packaged apps may download Bun on first launch                       |
| Exports look wrong         | Re-generate after fixing profile fields; check print CSS / font embed                            |

---

## Need help?

Maintainer contact is on the root [README](../../README.md#contact--security). Prefer GitHub Issues for bugs so others can find the answer.
