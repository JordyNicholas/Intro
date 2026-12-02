# Generate quality backlog

**Status:** Phases 1–4 and the three OOS follow-ups closed in #50. Permanent skips remain listed below.  
**Companions:** [`ROADMAP.md`](../ROADMAP.md) · [`design/SOLUTION_DESIGN.md`](../design/SOLUTION_DESIGN.md) · [`howto/04-use-the-app.md`](../howto/04-use-the-app.md)

This file records the completed generate-quality phases. Use the [current roadmap](../ROADMAP.md) and [MVP acceptance plan](../plan/MVP_PLAN.md) for the remaining work and release gates.

---

## Product rule (locked)

**One language per application.** `Application.lang` (`en` | `pt`) drives the whole application pipeline: wizard → company briefing → CV generate → letter generate → in-place revise. Not dual CV/letter chips.

Studio-global language (`intro-studio-lang-v1`) switches the studio interface and seeds **profile AI assist** and **new-application language suggestions** when models do not already imply PT. It does not override an open application’s `lang`.

---

## In-scope phases

### Phase 1 — Whole-process language _(done — #46)_

| ID    | Item                                                                                | Notes    |
| ----- | ----------------------------------------------------------------------------------- | -------- |
| GQ-L1 | `Application.lang` + resolve helpers; migrate `cvLang`/`letterLang` as read aliases | **Done** |
| GQ-L2 | Wizard: pick EN/PT; seed on create; suggest from model `defaultLang`                | **Done** |
| GQ-L3 | Detail: one language control in shared header; clear briefing on change             | **Done** |
| GQ-L4 | Generate CV/letter + revise + brief all read `app.lang`                             | **Done** |
| GQ-L5 | Docs: HOWTO + SOLUTION_DESIGN language rule                                         | **Done** |

### Phase 2 — Wrong / misaligned content _(done — #47)_

| ID    | Item                                                                | Notes                                              |
| ----- | ------------------------------------------------------------------- | -------------------------------------------------- |
| GQ-C1 | Letter slot hygiene (no raw résumé dump; tight proof; PT fallbacks) | **Done**                                           |
| GQ-C2 | Finish metadata-vs-narrative fact split in UI/prose                 | **Done**                                           |
| GQ-C3 | Briefing always rebuilt in `app.lang`; never cross-lang reuse       | **Done** (`briefing.lang` + `briefingMatchesLang`) |
| GQ-C4 | Profile→experience sanity (orphan wraps, junk bullets)              | **Done**                                           |
| GQ-C5 | Golden fixtures from real bad outputs (anonymized)                  | **Done**                                           |

### Phase 3 — Document design _(derive from models)_ _(done — #48)_

| ID    | Item                                                                               | Model fields to honor                              |
| ----- | ---------------------------------------------------------------------------------- | -------------------------------------------------- |
| GQ-D1 | Shared paper chrome (margins, type scale, list rhythm) with **model overrides**    | **Done** — `export/doc-chrome.ts`                  |
| GQ-D2 | Letter HTML/editor/print/PDF emit geometry from letter model (not bare `<p>` soup) | **Done** — `assembleLetterHtml` + length classes   |
| GQ-D3 | CV preview/export match template chrome (ruled/accent/plain, BR layout, skills)    | **Done** — density/heading/layout classes          |
| GQ-D4 | DOCX structure follows the same model-derived blocks                               | **Done** — spacing from length/density             |
| GQ-D5 | Optional: extend models with explicit design tokens later                          | Deferred — density/headingStyle sufficient for now |

### Phase 4 — Application desk UX _(done — #49)_

| ID    | Item                                                                | Notes    |
| ----- | ------------------------------------------------------------------- | -------- |
| GQ-U1 | Shared top = job + **one language** + facts; columns = CV \| letter | **Done** |
| GQ-U2 | Per-column empty states / regenerate interrupts                     | **Done** |
| GQ-U3 | HOWTO + UX conventions for two-column desk                          | **Done** |

---

## Follow-ups from OOS _(done — #50)_

| ID                    | Item                              | Notes                                                                           |
| --------------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| **GQ-L6** (was OOS-7) | Studio-global language preference | **Done** — `intro-studio-lang-v1` + header toggle; profile assist + wizard seed |
| **OOS-8** (soft half) | Soft one-page CV warn             | **Done** — `cv/page-warn.ts`; no truncation                                     |
| **OOS-10**            | Deeper generate/export e2e        | **Done** — CV+letter generate + dual export chrome                              |

---

## Permanent skips (do not implement)

| ID                    | Item                                                                      | Why                                                          |
| --------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **OOS-1**             | Pixel-perfect Harvard / Europass / BR PDF clones                          | Copyright + endless polish; models are structural references |
| **OOS-2**             | Mixed-language packs (EN CV + PT letter)                                  | Conflicts with whole-process `lang` rule                     |
| **OOS-3**             | Editable PDF round-trip                                                   | Stack lock: TipTap HTML → export                             |
| **OOS-4**             | Replacing TipTap / pdf-lib                                                | Needs a new ADR                                              |
| **OOS-5**             | Career-coach chat, multi-agent workflow, or scraping gated LinkedIn pages | Product spine is generate→edit                               |
| **OOS-6**             | Auto-send / apply-on-user’s-behalf                                        | Trust + compliance                                           |
| **OOS-8** (hard half) | One-page hard enforcement / automatic truncation                          | Invents omissions; soft warn only                            |
| **OOS-9**             | Signed installers / release secrets                                       | Release track on ROADMAP — needs maintainer secrets          |

---

## Suggested PR order

1. Phase 1 — **done (#46)**
2. Phase 2 — **done (#47)**
3. Phase 3 — **done (#48)**
4. Phase 4 — **done (#49)**
5. OOS follow-ups (GQ-L6, soft OOS-8, OOS-10) — **done (#50)**

Generate-quality track closed in #50 aside from permanent skips above. Job fetch, company facts, paper layout, and desk review shipped in #51.
