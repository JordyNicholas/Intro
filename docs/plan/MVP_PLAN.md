# MVP plan — Intro

**Status:** Living — process lock 16 Nov 2026  
**Companions:** [`../ROADMAP.md`](../ROADMAP.md) · [`../design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md) · [`../design/STACK.md`](../design/STACK.md)

---

## First quality milestone (16 Nov 2026)

The first quality milestone is reached when the core Intro flow produces a useful CV and cover letter in a real-world scenario.

> O primeiro marco de qualidade vem a partir do momento que o fluxo base do Intro produzir um CV e Cover Letters úteis em um cenário real.

Core flow: **profile → job → generate → review → export**.

### How we verify it

The milestone is met when **both** gates pass. Whatever fails becomes a criterion for the next slice. Slices 3 (useful review) and 4 (reliable AI) count toward the milestone **only** for what the test shows is missing.

#### Automated gate (CI)

The synthetic golden set passes the slice-1 gates with **zero violations**:

- no invented facts in the delivered CV or letter
- every `JobSpec.mustHave` item is covered (with a profile excerpt) or shown as an explicit gap
- correct language and schema

Recorded cassettes only — no paid provider calls in CI.

#### Manual acceptance test (owner: Jordy)

After slices 1 and 2, Jordy runs the core flow locally on **Windows or Ubuntu** with **his real profile** and **2 or 3 real job postings**. Nothing from that run goes into the repo.

Checklist:

- no invented facts
- required items covered or shown as gaps
- the job's strengths show up
- language and format are correct
- export works
- he would send the CV and letter with at most small edits

---

## Process (16 Nov 2026)

- **One PR per slice**, complete: logic, UI copy, tests, eval, docs. Review once at the end. No tests-only or follow-up PRs for the same slice.
- At most **two slices in parallel**.
- QA once at the end of each slice.
- Merge blockers: functional bugs, PII/security, serious a11y, invented facts in a delivered document. Cosmetic nits do not block.

## Slices

| #   | Slice         | Branch / PR                  | What it closes                                                                                                                      |
| --- | ------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Grounding     | `eng/f1-grounding` (this PR) | No invented facts in CV/letter. mustHave covered or gap. `lang_mismatch` on product warnings.                                       |
| 2   | Full fit map  | `eng/e-f3b-fit-map` (#141)   | Deterministic fit map + synonyms/evidence matching. Reuses `RequirementStatusRow`. `fitEnabled` stays a wizard prop, default false. |
| 3   | Useful review | not started                  | Only what the milestone test still shows is missing after 1+2.                                                                      |
| 4   | Reliable AI   | not started                  | Only what the milestone test still shows is missing after 1+2.                                                                      |

Slice 2 files this PR must **not** import or edit: `src/lib/fit/**`, `src/lib/profile/evidence.ts`, `src/lib/text/synonyms.ts`, `ApplicationWizard.svelte`, `wizard-state.ts`. Fit-map matching lives on #141.

---

## Current behavior (from code on this PR)

### Wizard / gates (`src/lib/job/wizard-state.ts`, `wizard-draft.ts`)

Steps: `job` → `outputs` → `details`. Company is not a logic step. `Application.fit` exists (`enabled` + optional `completedAt`); the wizard draft `fit` flag defaults to **false**. `gates()` emits:

- `no_output_selected` — blocking when CV, letter, and fit are all off
- `jd_empty` — blocking for fit, non-blocking for CV/letter
- `missing_job_title` — blocking for letter
- `profile_empty` — blocking for all
- `review_pending` — reserved; v2 draft never emits it

`createApplication` does not invent a letter when `outputs` is empty. Fit is not a generate output (`ApplicationOutput` is `cv` \| `letter`).

### Grounding (slice 1)

- **Support:** `historySupports` in `src/lib/cv/tailor-schema.ts`. Consecutive whole tokens. Hyphen, `&`, `.`, `+`, `#` stay inside a token (`C-level`, `R&D`/`P&D`, `go-to-market`, `Node.js`, `C++`). One-token `c` / `r` / `go` / `node` only match `skills[]`. `P&D` folds onto `R&D`.
- **Delivery:** `auditTailorSections` flags `unsupported_claim` / job-only vocab. `neutralizeDeliveredSections` **strips** those lines (or reverts the section to the profile draft) so they never reach HTML. Generation still succeeds; the user is warned.
- **Coverage:** `coverMustHave` in `src/lib/job/requirement-coverage.ts` → `GenerationStatus.coverage`. UI: `RequirementStatusRow` + `RequirementStatusList` (generation-free props: requirement, `covered` \| `partial` \| `gap`, optional quote, optional action snippet). Status is icon + text, PT/EN, keyboard-safe.
- **Language:** `langMismatch` in `src/lib/text/language.ts` (shared with eval). Product warning `lang_mismatch`. AI errors on the desk use translated `statusMessage`, not raw codes.
- **Eval:** existing golden cassettes + six synthetic F1 pairs in `src/lib/eval/grounding-fixtures.test.ts`. Invented facts in **final** output are blocking (`jd_vocab_leak` / `lang_mismatch`).

### Fit map (slice 2, not this PR)

`buildFitMap` / synonym tables / evidence quotes are #141. Slice 1 must not depend on them. The fit-map panel is expected to reuse `RequirementStatusRow`.

---

## Slice 1 acceptance

- Delivered CV/letter contain no invented facts (`unsupported_claim` / `jd_vocab_leak` do not remain in HTML).
- Every `mustHave` is covered (quote) or an explicit gap.
- PT/EN copy for warnings, coverage, and AI errors.
- Docs match code.
- CI 6/6 (format, lint, typecheck, test, build, e2e).
- No PII in fixtures (Acme Cloud / Harbor / Nimbus / Cedar / Jordan Example / example.com).
- Closed `it.fails`: product `lang_mismatch`. Remaining `it.fails` are the known #101 gaps (PT dates, numbers in words, meaning-preserving synonyms) — not F1.

Known leftover (not slice 1): meaning-preserving verb swaps and PT month forms still need a synonym/date table — slice 2 or later, already encoded as `it.fails` in `src/lib/eval/contract.test.ts`.
