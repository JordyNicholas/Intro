# UX conventions — Intro

**Status:** Living  
**Companions:** [`branding.md`](./branding.md) · [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md)

Shared product conventions that keep the letter-desk feel consistent across studio surfaces.

---

## Visual pattern (all Intro surfaces)

1. **Ink-on-vellum tokens** from `src/app.css` — no purple AI chrome, no dashboard card walls.
2. **One composition per viewport** — brand/section title, one support line, primary actions.
3. **Cards only for interaction** — provider pickers, template choosers. Lists use hairline rules, not boxed grids.
4. **Studio chrome** — sticky top lockup + connection chip + theme toggle (System / Light / Dark); **desktop (`md+`)** left rail (`StudioNav` vertical); **mobile** horizontal nav under the header (≥44px targets). Connection stays in the header (not duplicated in the rail).
5. **Controls** — `btn-primary` / `btn-secondary` / `field-input` shortcuts; sharp corners.
6. **Theme** — tokens on `:root` / `[data-theme="dark"]` in `src/app.css`; preference in `intro-theme-v1`; FOUC script in `src/app.html`. CV/letter paper (`.paper-sheet`) stays light.

---

## Confirm before interrupt

Any action that **abandons in-progress work** asks once via `confirmInterrupt(reason)` (`src/lib/ux/confirm-interrupt.ts`).

| Moment                                  | Example reason                                 |
| --------------------------------------- | ---------------------------------------------- |
| Leave new-application wizard with draft | “This application draft is not finished.”      |
| Cancel wizard                           | Same                                           |
| Clear / replace profile while editing   | “Clearing the profile removes imported facts.” |
| Load John Doe sample over a profile     | “Loading the sample replaces your current…”    |
| Overwrite generated CV / letter         | “Regenerate replaces the current draft.”       |
| Change CV / letter model with a draft   | “Changing the model keeps the current draft…”  |
| Change application language with drafts | “Changing language clears the company briefing…” |
| Delete application                      | “Deleting this application removes its drafts…” |
| Leave AI setup mid-wizard (optional)    | “AI setup is not finished.”                    |

Do **not** confirm:

- Saving / continuing within the same flow
- Navigating when there is no dirty state
- Opening Browse templates (draft is persisted to `sessionStorage`)
- Changing **studio** language (header EN/PT) — only affects assist defaults and new-app suggestions

Message shape: short reason + “Continue and leave this progress behind?”

---

## Studio language preference

Header **Lang EN/PT** (`intro-studio-lang-v1`) is the studio default for:

- Profile AI assist (`lang` on ingest-file / paste / url)
- New-application language suggestions when CV/letter models do not already imply PT

It does **not** change an open application’s `Application.lang`. That remains the one language for briefing, generate, and revise.

---

## Wizard draft persistence

New application progress is stored in `sessionStorage` under `intro-application-wizard-v1` until **Create application** succeeds or the user confirms discard.

- **Browse templates** keeps the draft and returns via `?return=/app/applications/new`.
- In-wizard **Back** restores the previous step from the same draft (not a blank remount).

---

## Pointer & controls

- All actionable controls use `cursor: pointer` (global CSS + Uno shortcuts).
- Prefer `btn-primary`, `btn-outline`, and `chip-btn` / `chip-btn-active` over ad-hoc borders.
- Native file inputs are hidden behind a styled `.file-btn` label.

---

## Profile sources are incremental

PDF/DOCX, URL, and paste are complementary — each import **merges** into the existing profile (`mergeProfiles`) rather than replacing it.

New applications redirect to Profile first when no usable profile exists (`?return=/app/applications/new`).

---

## Template sample preview

Clicking a CV miniature opens a John Doe sample built with `buildCvHtml` for that model.

---

## Application desk (two-column)

Application detail (`/app/applications/[id]`) is one desk, not a dashboard:

1. **Shared top** — job label, outputs, fact counts, and **one** EN/PT language control (whole pipeline).
2. **1 · Facts** — metadata chips + narrative approve/reject; Approve all only when narrative is proposed.
3. **2 · Generate** — CV \| letter columns (`lg:grid-cols-2` when both outputs); model pickers + generate/regenerate per column.
4. **3 · Edit & export** — same column layout; always visible. Missing drafts show a dashed empty state with **Generate … now** (same interrupt rules as regenerate). Export buttons appear only after that column has HTML. Soft **Length** note when a CV may exceed one page (heuristic from density — no truncation).

Language and facts stay above the columns so neither CV nor letter owns process settings.

---

## AI connection persistence

Public connection metadata is stored in `localStorage` (`intro-ai-connection-v1`). **API keys** live only in `sessionStorage` (`intro-ai-secret-v1`) for the tab session — never in durable localStorage.

- Closing the tab clears the key; metadata remains. Studio chip shows **re-enter key**; `/setup/ai` opens on the connect step.
- Legacy blobs that still embed `apiKey` in localStorage are migrated on load (key moved to session, stripped from durable store).
- **Brand lockup** in studio chrome goes to `/app` when a connection is already configured — not the marketing landing.
- **Landing** shows **Open studio** when connected; Configure AI is only the primary CTA for first-time setup.
- **AI settings** (`/setup/ai`) shows the current connection with Continue / Change when the session key is present.

---

## Template previews

Selecting a CV model shows a miniature paper preview (`TemplatePreview`) of section order and heading style — structure only, never copyrighted sample content.
