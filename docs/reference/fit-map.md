# Fit map

Companion to [`design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md). The map is a deterministic, profile-only overlay on the job posting. It is never stored on the application — only `Application.fit.enabled` and `completedAt` persist.

---

## 4.15 Evidence

`buildFitMap({ spec, profile, lang, jobText? })` in `src/lib/fit/fit-map.ts` walks JobSpec `mustHave` (max 8) then `keywords` (max 12) against a **profile-only** corpus (`src/lib/profile/evidence.ts`). Identity (name, email, phone, location, links) is not evidence. Headline is indexed as a span but does not by itself satisfy `profileHasEvidence`.

Rules QA reviews against:

- Every **evidenced** or **partial** item cites snippets that exist **literally** in the profile. The job posting is never a citation source.
- At most **3** quotes per item (`FIT_EVIDENCE_MAX`). `evidenceTotal` may be higher.
- Whole-token matching keeps `-`, `&`, and `.` inside a token, so `C-level`, `R&D`, `Node.js`, and `go-to-market` stay whole. Ambiguous aliases (`Node`, `Go`, `C`, `R`, …) match **only in `skills`**. Free-text “node of the graph”, “C-level”, “R&D”, and “go-to-market” must not evidence `Node.js` / `C` / `R` / `Go`.
- Legitimate twins **must** match: `C` in skills evidences spec `C`; `Node.js` in skills evidences spec `Node.js` (and the `Node` alias).
- Weak / partial: a multi-token term where at least one significant token appears as a whole token in the same span, but not every significant token. Single-token terms are never weak.
- The function is **pure and deterministic**: same input → identical `FitMap`. No LLM, no network, no clock.

Gates (first match wins):

| Result                                 | When                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------ |
| `{ ok: false, code: 'jd_empty' }`      | Blank `jobText` when provided, or spec with no must-have and no keywords |
| `{ ok: false, code: 'profile_empty' }` | Profile fails `profileHasEvidence`                                       |
| `{ ok: true, map }`                    | Items in JobSpec order, never sorted by status                           |

An empty job post blocks **only** the map. CV and letter still generate (wizard `jd_empty` is non-blocking for those outputs). A profile with no evidence must show the empty state in §10.10, not a map of zeros.

---

## 10.9 Wizard and gates

`FIT_CARD_SELECTABLE` in `src/lib/job/wizard-draft.ts` is the **single source** for the Fit card. `ApplicationWizard` imports that constant (there is no `fitEnabled` prop). The card is selectable; there is no “Coming soon” / “Em breve”.

`new/+page.svelte` must not pass a raw draft `fit` into `createApplication`. Restore and create both run `normalizeWizardDraftFit`, so a v2 draft saved with `fit: true` restores with the card checked, and a dump `fit: true` cannot enable `Application.fit` while the card is off.

| Intent                     | Behavior                                                                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Map-only                   | `createApplication({ outputs: [], fit: true })` — no CV, no letter. Wizard skips Details and creates from Outputs.                       |
| Nothing selected           | Empty outputs **and** fit off → `no_output_selected` (wizard + `createApplication`)                                                      |
| Empty job post + Fit       | Blocking `jd_empty` on the map only                                                                                                      |
| Empty job post + CV/letter | Non-blocking `jd_empty`; Continue still works                                                                                            |
| Empty profile evidence     | Blocking `profile_empty` for generate; the desk panel still explains what to fill in if a map-enabled app is opened with an empty corpus |

---

## 10.10 Panel (U-F3-13)

Each requisite is a `RequirementStatusRow` (`<li>` in a list, `src/lib/components/RequirementStatusRow.svelte`) so the generation screen can show the same covered / gap / partial row without a second component. Props: `requirement`, `status` (`covered` | `partial` | `gap`), `citation` (profile quote or quotes), and `action` (href + label, e.g. Edit profile). Status is an **icon plus text** (Covered / Partial / Gap and Coberto / Parcial / Em falta) and the action is a keyboard-focusable link. Color on the chip is extra, not the only signal.

`FitMapView` on the application desk (when `app.fit.enabled`) renders each requisite as:

| Domain status | Panel                                         |
| ------------- | --------------------------------------------- |
| `evidenced`   | **Covered**, with up to three profile quotes  |
| `weak`        | **Partial**, with the partial citations       |
| `not_found`   | **Gap**, with a next action: **Edit profile** |

Empty states (never a list of `not_found` rows):

- **Job post empty** — “Fit map needs a job posting…”. CV/letter chrome on the same desk stays available.
- **Profile has no evidence** — explains that a summary, experience, education, skills, languages, or certifications are needed; primary action is Edit profile.

The payload is derived on the desk. A successful calc stamps `completedAt` (`markFitCompleted`); “mapa pronto” is `enabled && completedAt`. Keyboard, screen reader, and axe stay clean without new waivers. Copy is pt-BR and en. Surfaces use M3 tokens. The panel must not overflow at 320px.
