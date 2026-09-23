# How to use Intro

End-user guide. For install from source and scripts, see the root [README](../README.md). For changing the product, see [CONTRIBUTING.md](../CONTRIBUTING.md).

---

## 1. Run the app

```bash
bun install
bun run dev
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317).

**Desktop (optional):** after install, `bun run tauri:dev` for the shell (CLI providers + OS keychain). Packaged builds: [desktop packaging](./reference/desktop-packaging.md). Releases: [release checklist](./reference/release-checklist.md).

### Fast demo path

1. **Configure AI** → Manual only (no key needed).
2. **Profile** → Load John Doe sample (or import a PDF).
3. **Templates** → choose a model.
4. **New application** → paste a job → Generate → Edit → Export.

---

## 2. Configure AI

Open **Configure AI** (`/setup/ai`).

| Mode       | When to use                                     |
| ---------- | ----------------------------------------------- |
| **API**    | Gemini, OpenAI, or OpenRouter with your own key |
| **Local**  | Ollama on a machine the studio can reach        |
| **CLI**    | Desktop only — spawn a local CLI agent          |
| **Manual** | No LLM; deterministic drafts only               |

Use **Test connection** before leaving the wizard. Keys stay in session storage in the browser; on desktop you can use the OS keychain.

Details: [ai-connection](./reference/ai-connection.md) · [ai-integration](./reference/ai-integration.md).

---

## 3. Import your profile

Studio → **Profile**.

1. Upload a PDF/DOCX, paste text, or try a profile URL (URLs often fail — keep a file backup).
2. Optionally enable **AI assist** to normalize structure (still grounded in your source text).
3. Review identity, experience, skills; fill gaps the parser marked.

Your profile is the source of truth for generation.

---

## 4. Choose a CV template

Studio → **Templates**.

- Pick a curated model, customize a blank, or upload a CV to infer section order.
- Preview shows a **John Doe** sample — structure only, not your data.

---

## 5. Create an application

Studio → **Applications** → new.

1. Paste or fetch a **job** description.
2. Optionally research the **company** (site / notes); approve proposed facts.
3. Choose outputs: CV, letter, or both; set language where offered.
4. Generate, then edit in the TipTap editors.
5. Export **DOCX**, **PDF**, or print.

Company facts start as **proposed**; generation uses **approved** facts (or an explicit approve-all).

---

## 6. Tips for good results

- Prefer a clean PDF/DOCX export of your CV over a scraped LinkedIn page.
- Approve only company claims you believe; reject invented culture fluff.
- Re-run generate after editing the profile or changing the template.
- Manual mode still builds deterministic drafts when you do not want an LLM.

---

## 7. Troubleshooting

| Symptom                    | Try                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| Connection test fails      | Check key, model id, and endpoint; see [ai-integration failures](./reference/ai-integration.md) |
| URL ingest empty           | Paste the page text instead                                                                     |
| Desktop studio won’t start | Ensure port `4317` is free; packaged apps may download Bun on first launch                      |
| Exports look wrong         | Re-generate after fixing profile fields; check print CSS / font embed                           |

---

## Need help?

Maintainer contact is on the root [README](../README.md#contact--maintainer). Prefer GitHub Issues for bugs so others can find the answer.
