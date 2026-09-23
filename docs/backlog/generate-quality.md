# Generate quality backlog

**Status:** Living plan after #45 (soft-wrap, `Company:` leak filter, two-column application UX).  
**Companions:** [`ROADMAP.md`](./ROADMAP.md) · [`design/SOLUTION_DESIGN.md`](./design/SOLUTION_DESIGN.md) · [`howto/04-use-the-app.md`](./howto/04-use-the-app.md)

This file tracks the remaining work from generate-quality feedback (unusable CV/letter formatting, wrong/misaligned content, EN–PT mixing, application desk UX). Prefer this over chat history when picking the next PR.

---

## Product rule (locked)

**One language per application.** `Application.lang` (`en` | `pt`) drives the whole application pipeline: wizard → company briefing → CV generate → letter generate → in-place revise. Not dual CV/letter chips.

---

## In-scope phases

### Phase 1 — Whole-process language _(this PR)_

| ID | Item | Notes |
| --- | --- | --- |
| GQ-L1 | `Application.lang` + resolve helpers; migrate `cvLang`/`letterLang` as read aliases | **Done** |
| GQ-L2 | Wizard: pick EN/PT; seed on create; suggest from model `defaultLang` | **Done** |
| GQ-L3 | Detail: one language control in shared header; clear briefing on change | **Done** |
| GQ-L4 | Generate CV/letter + revise + brief all read `app.lang` | **Done** |
| GQ-L5 | Docs: HOWTO + SOLUTION_DESIGN language rule | **Done** |

### Phase 2 — Wrong / misaligned content

| ID | Item | Notes |
| --- | --- | --- |
| GQ-C1 | Letter slot hygiene (no raw résumé dump; tight proof; PT fallbacks) | `letter/build.ts` |
| GQ-C2 | Finish metadata-vs-narrative fact split in UI/prose | `text/claims.ts` + facts UI |
| GQ-C3 | Briefing always rebuilt in `app.lang`; never cross-lang reuse | tailor paths |
| GQ-C4 | Profile→experience sanity (orphan wraps, junk bullets) | structure / generate gate |
| GQ-C5 | Golden fixtures from real bad outputs (anonymized) | regression tests |

### Phase 3 — Document design _(derive from models)_

Document look must come from the **chosen CV / letter model** where the model already defines visual or structural parameters — not a one-size generic sheet.

| ID | Item | Model fields to honor |
| --- | --- | --- |
| GQ-D1 | Shared paper chrome (margins, type scale, list rhythm) with **model overrides** | CV: `density`, `headingStyle`, `layout`; Letter: `length`, `salutationStyle`, `closeStyle` |
| GQ-D2 | Letter HTML/editor/print/PDF emit geometry from letter model (not bare `<p>` soup) | `slots`, `length`, salutation/close |
| GQ-D3 | CV preview/export match template chrome (ruled/accent/plain, BR layout, skills) | `sections`, `sectionLabels*`, `layout` |
| GQ-D4 | DOCX structure follows the same model-derived blocks | export adapters |
| GQ-D5 | Optional: extend models with explicit design tokens later (margins, name size) only if density/headingStyle prove insufficient | domain templates |

**Rule for Phase 3:** If a model already expresses a design knob, builders and exporters must read it. Do not invent a parallel design system that ignores templates.

### Phase 4 — Application desk UX (finish)

| ID | Item | Notes |
| --- | --- | --- |
| GQ-U1 | Shared top = job + **one language** + facts; columns = CV \| letter | partly done in #45 |
| GQ-U2 | Per-column empty states / regenerate interrupts | polish |
| GQ-U3 | Docs screenshots / HOWTO for two-column desk | docs |

---

## Out of scope (still needed elsewhere — backlog only)

These stay **out of the generate-quality phases** but are tracked so they are not forgotten. They are not blockers for Phases 1–4 unless noted.

| ID | Item | Why out of scope here | Needed when |
| --- | --- | --- | --- |
| **OOS-1** | Pixel-perfect clones of Harvard / Europass / BR PDF samples | Copyright + endless polish; models are structural references | Never as a v1 goal; optional “inspiration” only |
| **OOS-2** | Mixed-language packs (EN CV + PT letter in one application) | Conflicts with whole-process `lang` rule | Only if product later adds explicit multi-pack applications |
| **OOS-3** | Editable PDF round-trip | Stack lock: TipTap HTML → export; no PDF editing | Post-v1 if users demand |
| **OOS-4** | Replacing TipTap / pdf-lib | Stack decision | Only with a new ADR |
| **OOS-5** | Career-coach chat / multi-agent / RAG LinkedIn scrape | Product spine is generate→edit, not chat | Explicitly skipped |
| **OOS-6** | Auto-send / apply-on-user’s-behalf | Trust + compliance | Not planned |
| **OOS-7** | Studio-global language preference independent of applications | Phase 1 scopes lang to the application; profile ingest may still default EN | Follow-up after Phase 1 if PT-first users need profile assist in PT without an open app (**GQ-L6** candidate) |
| **OOS-8** | One-page hard enforcement / automatic truncation | Guidance + optional warn only in Phase 3 | Soft warn OK; hard crop invents omissions |
| **OOS-9** | Signed installers / release secrets | Release track on ROADMAP | Unrelated to generate quality |
| **OOS-10** | Deeper generate/export e2e beyond current Playwright | P5 done for smoke; expand when Phase 3 chrome stabilizes | After GQ-D* |

---

## Suggested PR order

1. **Phase 1** (this track) — `Application.lang` end-to-end  
2. **Phase 2** — content truth + fixtures  
3. **Phase 3** — model-derived document craft  
4. **Phase 4** leftovers — desk polish  

Update status in this file when a phase ships.
