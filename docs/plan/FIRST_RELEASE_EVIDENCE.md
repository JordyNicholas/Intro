# First-release evidence

**Status:** Synthetic checkpoint only. The first-release gate is open.

**Scope:** [MVP acceptance plan](./MVP_PLAN.md) · [Roadmap](../ROADMAP.md) · [Tests and fixtures](../testing.md)

## Synthetic checkpoint: 2026-12-04

- **Source:** [`afda02b`](https://github.com/JordyNicholas/Intro/commit/afda02b21c84457bbc89a8a3715568e447e1debc), Intro `0.0.1` source version. This is not an installer, signed build, or release candidate tag.
- **Environment:** Debian 13, Bun 1.4.3, Node 24.22.3, Playwright 1.63.0, Chromium 153.0.8010.0. Browser tests used the production web preview.
- **Inputs:** Synthetic profiles and postings only, in English and Brazilian Portuguese. Manual generation used no provider. Assisted generation used controlled synthetic replies and a local replay server, not a live model. The held-out document fixture version was `documents-v1`; replay CV prompt version 2 and letter prompt version 3.

| Check                      | Observed on this checkpoint                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server suite               | 1,315 passed and 21 expected failures. No unexpected server failures.                                                                                                                                                                                                                                                                                                                                                     |
| Strict held-out evaluation | Eight tests passed. None of the eight scored Manual/replay documents contained a labeled unsupported claim. The Brazilian Portuguese CV occupied two A4 pages, and required gaps stayed visible in coverage.                                                                                                                                                                                                              |
| Browser journey            | 30 passed with one worker: Manual setup, timeout and oversized-posting paste recovery in both languages, fit-only and mixed applications, scoped revision behavior, and actual edited PDF/DOCX downloads. Export checks include Harvard, Brazilian, Oxford, Stanford, Europass-inspired, and Yale models. An earlier two-worker run in this environment hit hydration failures and timeouts; it is not counted as a pass. |
| Repository verification    | All six jobs passed on [PR #197's final CI run](https://github.com/JordyNicholas/Intro/actions/runs/47236039993). Its head and the checkpoint merge commit have the same source tree.                                                                                                                                                                                                                                     |

The replay check validates Intro's decisions against fixed responses. It does not measure current provider quality or certify factual equivalence for wording outside the scored fixtures. Recorded claims that the checker rejected are not counted as claims in the delivered file.

Reproduce with the documented Bun and Playwright setup:

```sh
bun run test
INTRO_REQUIRE_CLEAN_DOCUMENTS=1 bun run eval:documents
bun run test:e2e --workers=1 e2e/smoke.spec.ts e2e/job-intake.spec.ts e2e/fit-map.spec.ts e2e/rewrite-actions.spec.ts e2e/generate-export.spec.ts e2e/reference-layouts.spec.ts
```

### Known automated gaps

The expected failures are not release passes. They cover legitimate Brazilian Portuguese date spellings, values written as words, and meaning-preserving synonyms in the evidence checker; paragraph repair when an assisted cover letter's sections arrive out of order; matching noisy or translated job titles in the letter opening; and redaction of a local CLI diagnostic. See the [testing guide](../testing.md) and the named tests in [`contract.test.ts`](../../src/lib/eval/contract.test.ts), [`letter/tailor.test.ts`](../../src/lib/letter/tailor.test.ts), and [`cli-error.test.ts`](../../src/lib/ai/cli-error.test.ts). The synthetic checkpoint is not complete implementation of the roadmap.

## Before any release decision

| Gate                            | Evidence still needed                                                                                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows and Ubuntu installers   | Record the exact unsigned or signed artifacts and build, then verify clean installation, native WebViews, startup, restart, and data recovery. Test offline first run only for packages meant to work offline.             |
| Owner acceptance                | Privately run one real profile and two or three postings on the intended desktop build, including paste recovery. Evaluate sendability after small edits and record only anonymized findings.                              |
| Native document fidelity        | Open the exported DOCX in Word or LibreOffice and check editable content, paper size, flow, and spacing; verify PDF in a native viewer. Browser tests inspect the actual downloaded bytes but do not replace these checks. |
| Provider and release operations | Confirm a separately authorized live provider case and Manual fallback. Record supported targets, known issues, signing status, and rollback before tagging or publication.                                                |

No native installers, signing, tagging, publishing, or private materials were used for this checkpoint. For an unsigned acceptance build, use the [manual unsigned path](../reference/release-checklist.md#demo-without-signing) on a ref that includes it. Keep signing off and check that the signing jobs were skipped.
