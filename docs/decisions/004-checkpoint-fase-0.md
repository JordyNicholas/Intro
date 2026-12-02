# Phase 0 checkpoint (U-F0-12)

**Status:** Accepted

**Date:** 2026-10-20

**Item:** U-F0-12, Intro’s Material 3 migration plan (Path A UX estimates from v3.8)

**Companions:** [ADR 003](./003-material-3-padrao.md) · [Visual harness](../reference/visual-harness.md) · [Original checkpoint](https://github.com/JordyNicholas/Intro/blob/4d7c7c162ccffa3974ee5221b192420a27fe8525/docs/decisions/004-checkpoint-fase-0.md)

Jordy directly approved the checkpoint and its three recommendations on October 20, 2026 at 09:04 BRT. This is a historical documentation decision.

## Context

The migration plan called for a Phase 0 estimate check and an agreement on visual baselines before U-F2-2. The checkpoint was partial. The 144-cell Chromium Linux baseline landed in [#91](https://github.com/JordyNicholas/Intro/pull/91) on October 20 at 00:11 BRT. The manual native Tauri/WebKit script remained open.

## Decision

1. **Path A UX estimate:** retain 196.55 workdays from plan v3.8. Track a ±25% range (147.41–245.69 days). The upper half became more likely after rework in 10 of 24 QA rounds and six PRs for U-F2-1. This range was for monitoring.
2. **WebKit baseline:** schedule after U-F2-2 and before Phase 3. Chromium Linux is the existing baseline.
3. **Snapshot regeneration:** use integer-pixel harness cells and a maintainer-only Ubuntu 24.04 workflow for minimal snapshot changes. The maintainer creates and applies `baseline-update`. The `regen` job runs branch code with read permissions and uploads Linux PNGs. The `commit` job has write access and uses a clean checkout, validates the branch with `check-ref-format`, excludes `main`, and retrieves artifacts under `$RUNNER_TEMP/regen`. It copies regular files matching `^[a-z0-9-]+-linux\.png$` and the eight-byte PNG signature into the snapshot directory. No branch code runs in that job. It disables hooks, commits with `--no-verify`, and pushes last. Dispatch CI after a push made with `GITHUB_TOKEN`. The full snapshot bot remains U-F4-6. [Workflow](../../.github/workflows/baseline-regen.yml) · [Baseline strategy](../reference/visual-harness.md#baseline-strategy)

## Merged work at the checkpoint

All timestamps are BRT. The spike had a commit and no PR.

| Item                                      | PR or commit                                                                                                                                                                                                                                                                                                                                  | Date and time                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| U-F0-1 Material 3 ADR                     | [#74](https://github.com/JordyNicholas/Intro/pull/74)                                                                                                                                                                                                                                                                                         | Oct 16, 16:57                                    |
| U-F0-1b reservations                      | [#79](https://github.com/JordyNicholas/Intro/pull/79)                                                                                                                                                                                                                                                                                         | Oct 16, 18:19                                    |
| U-F0-2 library spike                      | [`5670c92`](https://github.com/JordyNicholas/Intro/commit/5670c92)                                                                                                                                                                                                                                                                            | Oct 16                                           |
| U-F2-1 token generator and follow-ups     | [#81](https://github.com/JordyNicholas/Intro/pull/81) · [#82](https://github.com/JordyNicholas/Intro/pull/82) · [#83](https://github.com/JordyNicholas/Intro/pull/83) · [#84](https://github.com/JordyNicholas/Intro/pull/84) · [#85](https://github.com/JordyNicholas/Intro/pull/85) · [#86](https://github.com/JordyNicholas/Intro/pull/86) | Oct 19, 17:01, 17:11, 17:28, 17:41, 17:56, 18:07 |
| U-F0-7a component infrastructure          | [#87](https://github.com/JordyNicholas/Intro/pull/87)                                                                                                                                                                                                                                                                                         | Oct 19, 18:25                                    |
| Q-F0-T CSS fallbacks                      | [#88](https://github.com/JordyNicholas/Intro/pull/88)                                                                                                                                                                                                                                                                                         | Oct 19, 18:46                                    |
| Material 3 tokens and rules documentation | [#89](https://github.com/JordyNicholas/Intro/pull/89)                                                                                                                                                                                                                                                                                         | Oct 19, 19:03                                    |
| U-F0-7b harness route                     | [#90](https://github.com/JordyNicholas/Intro/pull/90)                                                                                                                                                                                                                                                                                         | Oct 19, 20:59                                    |
| U-F0-5 Linux visual baseline              | [#91](https://github.com/JordyNicholas/Intro/pull/91)                                                                                                                                                                                                                                                                                         | Oct 20, 00:11                                    |

The app had yet to import the generated CSS at the checkpoint.

## Partial completion and remaining gates

| Item                             | Checkpoint result                                                                                                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U-F0-3, U-F0-4, U-F0-6           | WebView CSS / `window.confirm` spike, AI Playwright characterization, and rewrite / blur / undo / 390px checks lacked verified delivery.                              |
| U-F0-8 and Q-F0                  | Harness recorded named axe findings. Native WebKit, forced colors, Dialog trap, Menu, and axe on open Dialog/Snackbar were pending, alongside QA-AXE-002/004/005/006. |
| U-F0-9, U-F0-10, U-F0-11         | Wizard secret-free draft test, license opinion and NOTICE, and repository contribution conventions were pending.                                                      |
| Wordmark and document typography | Open in ADR 003.                                                                                                                                                      |
| Harness coverage                 | Eleven original QA items remained open. See [pending coverage](../reference/visual-harness.md#pending-coverage-for-u-f0-5).                                           |
| T4 / U-F2-2c                     | Caution foreground and container aliases remained pending after #84.                                                                                                  |
| Q-F8, F-PII-b, #80               | Export harness was open. History PII review awaited Jordy’s final confirmation. [#80](https://github.com/JordyNicholas/Intro/pull/80) remained a draft until F-1b.    |

U-F0-0 (CI/E-F-1) and F-PII-a/a2 stayed in the engineering track. Q-F0-T was the outstanding manual gate for U-F2-2. PR #88 added CSS fallbacks, and WebKitGTK 2.36 remained unverified. Integer-pixel cells and minimal snapshot regeneration were delivered. ADR 003 kept formal Path A library acceptance conditional on the native Tauri verification. WebKit baseline timing is after U-F2-2.

## Follow-up — harness fidelity

PR #93 (`4b1a249`) preserved the three decisions and tightened visual verification.

1. **CSS isolation.** Harness chrome classes use `harness-page__*`, `harness-cell__*`, and `harness-section__*`. Earlier descendant rules leaked margin and letter spacing into product elements. The unit test rejects selectors that can match inside `.harness-cell__body`. Specimen attributes continue to drive forced hover, focus, and in-cell dialogs.
2. **Absolute pixel cap.** Use `maxDiffPixels: 64` with `maxDiffPixelRatio: 0.002`. Playwright 1.63 uses the stricter budget, which keeps wide cells sensitive to small layout changes.
3. **Negative example.** Adding a 2px top margin to a paragraph in `sample-cv-dialog--default--light` must yield a pixel-diff failure.
