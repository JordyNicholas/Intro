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
5. **Controls** — `btn-primary` (filled) / `btn-secondary` (text) / `btn-outline` / `chip-btn` / `field-input` shortcuts. M3 shape scale: buttons and chips full/pill; fields extra-small (4dp); cards/notices medium (12dp). Document surfaces (`.paper-sheet`, `.letter-editor-surface`) stay square.
6. **Theme** — tokens on `:root` / `[data-theme="dark"]` in `src/app.css`; preference in `intro-theme-v1`; FOUC script in `src/app.html`. CV/letter paper (`.paper-sheet`) stays light.

---

## Confirm before interrupt

Any action that **abandons in-progress work** asks once. The new-application wizard uses the M3 `Dialog` (Bits UI). Other studio surfaces still use `confirmInterrupt(reason)` (`src/lib/ux/confirm-interrupt.ts` → `window.confirm`) until they adopt the same primitive.

| Moment                                  | Example reason                                   |
| --------------------------------------- | ------------------------------------------------ |
| Leave new-application wizard with draft | “This application draft is not finished.”        |
| Cancel wizard                           | Same                                             |
| Clear / replace profile while editing   | “Clearing the profile removes imported facts.”   |
| Load John Doe sample over a profile     | “Loading the sample replaces your current…”      |
| Overwrite generated CV / letter         | “Regenerate replaces the current draft.”         |
| Change CV / letter model with a draft   | “Changing the model keeps the current draft…”    |
| Change application language with drafts | “Changing language clears the company briefing…” |
| Delete application                      | “Deleting this application removes its drafts…”  |
| Leave AI setup mid-wizard (optional)    | “AI setup is not finished.”                      |

Do **not** confirm:

- Saving / continuing within the same flow
- Navigating when there is no dirty state
- Opening Browse templates (draft is persisted to `sessionStorage`)
- Changing **studio** language (header EN/PT) — only affects assist defaults and new-app suggestions

Message shape: short reason + “Continue and leave this progress behind?”

---

## Studio language preference

Header **Lang EN/PT** (`intro-studio-lang-v1`) switches the studio interface (nav, profile, templates, new-application wizard, AI setup, and the application desk chrome) and is the default for:

- Profile AI assist (`lang` on ingest-file / paste / url)
- New-application language suggestions when CV/letter models do not already imply PT

It does **not** change an open application’s `Application.lang`. That remains the one language for briefing, generate, and revise.

---

## Notices

A result that does not change the page (profile saved, template updated) appears in a fixed notice at the top of the viewport. It fades in over 200ms (`short4` + standard easing), opacity only, and a confirmation dismisses itself. The auto-dismiss timer pauses while the notice is hovered **or** focused and resumes only when both are false. Copy is resolved from the current studio language so a language toggle re-renders an already-shown notice. Caution and failure stay until dismissed. Dismissing a global notice moves focus to a remaining dismiss control, else `[data-notice-focus]` on the nearby page heading, else the first `h1`/`h2`/`h3`, else `main` — not to `document.body`. A `tabindex="-1"` added for that move is removed on blur so it is not permanent. When the JobSpec “requirements updated” notice goes away, focus moves to the JobSpec heading if it was on the notice — not to `document.body`.

Failures the person must fix stay on the control that failed. “Needs review” stays on the profile fields as a caution note.

Failure notices and the setup connection error use an M3 **error card**: 12dp corners, `error-container` / `on-error-container` (not filled `--danger`), an error icon, and `overflow-wrap: anywhere` so long paths wrap. The connection card is a `role="group"` with `aria-labelledby` (title) and `aria-describedby` (summary) so the focused `tabindex="-1"` container has a name. The one-line summary uses `role="alert"`. 1–3 next steps from the error code, Retest, and a collapsed **Show details** disclosure (`aria-expanded` / `aria-controls`) with monospace raw details and **Copy details**. It stays inline so Back/Retest remain usable — not a modal. Eng’s bilingual `summary[lang]` is the card summary when present (so PT keeps “CLI não encontrado no PATH”); `failure.message` is not shown or copied then. Connection-test `schema_invalid` and ping `invalid_json` put expected `{"ok":true}` next to **Received** from `detail` only. `cli_workspace_trust` (or a Workspace Trust phrase in the message) maps to the Cursor CLI trust hint (`--trust` or accept the prompt in a terminal).

**Save profile** continues to the new-application wizard when the visit arrived with `?return=/app/applications/new`. Otherwise it stays on the review and shows the confirmation notice.

---

## Wizard draft persistence

New application progress is stored in `sessionStorage` under `intro-application-wizard-v1` until **Create application** succeeds or the user confirms discard.

- **Browse templates** keeps the draft and returns via `?return=/app/applications/new`.
- In-wizard **Back** restores the previous step from the same draft (not a blank remount).
- Restoring a draft does not move focus to the hidden step heading (`await tick()` before ending restore, so the wizard sees the restored step while `restoring` is still true). After a user step change, delayed heading focus is skipped if the user is already in a field. A disabled busy control counts as free to move only when it is inside the old step pane.

---

## Pointer & controls

- All actionable controls use `cursor: pointer` (global CSS + Uno shortcuts).
- Prefer `btn-primary`, `btn-outline`, `btn-secondary` (text, not underline), and `chip-btn` / `chip-btn-active` over ad-hoc borders.
- Native file inputs are hidden behind a styled `.file-btn` label (same pill as filled buttons).

---

## Profile sources are incremental

PDF/DOCX, URL, and paste are complementary — each import **merges** into the existing profile (`mergeProfiles`) rather than replacing it.

New applications redirect to Profile first when no usable profile exists (`?return=/app/applications/new`).

---

## Template sample preview

Clicking a CV miniature opens a John Doe sample built with `buildCvHtml` for that model.

---

## Application desk (one task)

Application detail (`/app/applications/[id]`) is one desk, not a dashboard:

1. **Shared top** — job label, outputs, fact counts, and **one** EN/PT language control (whole pipeline). The step line is in the accessibility tree.
2. **Facts, until review is finished** — a new application opens here. Job-field chips are context. Narrative claims are grouped: notes, then the company site, then LinkedIn. Each row has **Approve this claim** (outline) and **Reject this claim** (secondary). The only filled button is **Continue to generate**, and it stays disabled until every narrative claim is approved or rejected. Generate and the editors are not on this task.
3. **After continue** — the draft is the primary pane and facts are the supporting pane. Below 840px, one pane is on screen and a control names the other. From 840px up, the facts pane sits beside the draft. CV and letter share a row only at that width, and only after both drafts exist. An empty editor says what will appear and does not contain a second Generate. A failed generate or rewrite sits on the button that failed.
4. **Edit and export** — export buttons appear only after that column has HTML. Soft **Length** note when a CV may exceed one page (heuristic from density — no truncation). PDF and Print stay the document.

CV and cover letter generation run one at a time within the application desk. The other Generate action stays disabled with a localized explanation until the active request completes, fails, or is cancelled. Existing drafts remain accessible, and the existing stale-result protections still apply.

Fact actions, the continue button, and the desk alert have English and Portuguese strings. Errors state the failure without an apology.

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

---

## Screen transitions

Studio route changes use the View Transitions API (`onNavigate` + `document.startViewTransition`) with M3 shared-axis X (forward slides left, back slides right). If the API is missing or `prefers-reduced-motion: reduce` is on, the swap is instant. Wizard step changes use the same axis on `.wizard-pane` and move focus to `#wizard-step-heading` after the transition.

### Profile and application dates

Use the same date picker in profile history, certifications, and application filters.
Profile entries may use a year alone or select a month. A missing value stays missing; an ongoing
role is distinct from an unknown end date. Opening a picker does not rewrite imported values.
Calendar filters require an exact day and store a local calendar date, not a UTC timestamp.

For full CV paste, retain headings and bullet structure in the editor, then submit plain text with
line breaks and list markers. The rich formatting is not part of the exported CV. Certifications
keep title, optional issuer, issue date, and expiration date; existing title-only records remain
editable, and dates/issuer must not be inferred from adjacent certification titles.

Skills, languages, and links each use one editable row per entry. Skill level and language
proficiency are optional. Offer Basic through Expert for skills, CEFR A1 through C2 plus Native
for languages, and a descriptive label when those scales do not fit. Never derive one scale from
the other or assign a level to a bare imported name. Optional link titles do not replace URLs.

### Profile Review section order

Use one equal-width stack for the section editors. A sticky index on desktop and a compact index
above the editors on narrow screens follow the same order as the visible cards and keyboard flow.

The most recent CV with at least two recognizable, nonempty content headings supplies the observed
order. Place contact details first if there was no contact heading, then append the remaining
editable sections in the default order. Otherwise show a labeled default order. LinkedIn imports
do not set the display order, and profiles saved before this feature can recover it by reimporting
the CV. The order is only for Profile Review; CV templates still control generated documents.

### Contact entries

The phone field is optional. Keep imported formatting untouched until the user edits it; the
international country selector and validation work locally.

Location fields stay editable by hand. **Search cities online** opens a separate, initially empty
search and explains that typed city or region queries leave Intro. It does not send an existing
location, device coordinates, phone number, or any other profile field. Only the chosen display
label is saved. Configure `INTRO_PHOTON_URL` to enable actual suggestions using a suitably operated
[Photon instance](https://github.com/komoot/photon); Intro does not use the public demo by default.
On supported local deployments you can point it to a local instance instead. Search failure or a
missing configuration does not prevent saving a manually entered location.
