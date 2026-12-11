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

## Current-main synthetic checkpoint: 2026-12-04

Verified [`b440c19`](https://github.com/JordyNicholas/Intro/commit/b440c19d46c5f9319918ea693a7eb889137dee7b), source version `0.0.1`, on Debian 13 with Bun 1.4.3, Node 24.22.3, Playwright 1.63.0, and Chromium 153.0.8010.0. This used the synthetic fixtures, replay setup, and test files listed above. Browser checks ran against the production preview with one Chromium worker.

- Server suite: 1,342 passed, 20 expected failures, no unexpected failures. The remaining expected failures concern legitimate date forms, numbers in words, faithful synonyms, translated job titles, or diagnostic redaction.
- Strict held-out evaluation: all eight tests passed and the scored files had no labeled unsupported claims. Out-of-order replay letters now verify a coherent deterministic fallback; that does not demonstrate that rearranging assisted prose is safe.
- Browser journey: all 40 targeted browser tests passed. They exercised Manual setup, fit-only and combined applications, job-paste recovery, reviewable rewrites, and actual PDF and Word downloads after edit and reopen, including an uploaded Word model.
- [Repository checks for #211](https://github.com/JordyNicholas/Intro/actions/runs/47258196364) passed on the same source tree. The [offline intake benchmark](../testing.md#synthetic-intake-timings) includes synthetic DOCX and PDF uploads. Neither result represents a native install, native document-viewer check, live provider, or real application.

## Staged desktop startup checkpoint: 2026-12-07

The unchanged [`9040070` source](https://github.com/JordyNicholas/Intro/commit/90400704a90b95903ff9dbd888ce4b2470406325) built its desktop resources and bound a loopback port on Debian 13 (x64, Bun 1.4.3), but `GET /setup/ai` returned HTTP 500 outside the checkout: adapter-node needed `valibot` and the staged files contained no production dependencies. Port readiness did not establish usable startup.

With the packaging fix staged and copied outside the checkout, the [payload smoke](../reference/desktop-packaging.md#check-the-staged-payload-before-native-testing) passed setup and synthetic Manual job intake. Seven Chromium checks against that same staged adapter passed: timeout and oversized-posting paste recovery in both languages, and edited Oxford, Stanford, and Europass-inspired PDF/DOCX exports. The dependency-inclusive staging directory was about 246 MiB on that machine (~66 MiB as a tar.gz), versus ~7 MiB before the fix. Neither size is a Tauri installer measurement.

Native Ubuntu and Windows remain open. The source test host was Debian without an Ubuntu desktop session, Rust/Cargo, GTK or WebKitGTK development libraries, or display; the tested commit had no existing Desktop build artifact. The smoke did not exercise first-run Bun download, native data reopen, native document viewers, or private/live-provider acceptance.

### Desktop mirror restart check: 2026-12-07

The staged adapter at [`fffba30`](https://github.com/JordyNicholas/Intro/commit/fffba300dafaea6580cf7d622d18475961d1f1ec), started on Debian 13 x64 as an unprivileged user with the packaged Bun version (1.2.23), returned `503 db_open_failed` when its relative SQLite path resolved under non-writable resources. An absolute file URL under a writable sibling app-data directory preserved synthetic preferences across a complete server restart, including spaces and accented characters in the path. The extended [staged smoke check](../reference/desktop-packaging.md#check-the-staged-payload-before-native-testing) verifies that recovery directly through the database API rather than relying on WebView storage.

Native Ubuntu DEB and AppImage should be verified separately, with an empty Bun cache for a slim build. The staged pass does not verify Tauri path resolution, the first-run download, Windows, or native WebViews.

### Native Ubuntu launcher comparison: 2026-12-08 (UTC)

Locally built unsigned amd64 DEBs were installed on Ubuntu 22.04.5 LTS (kernel 5.15, WebKitGTK 2.50.4) in a disposable VM. Each trial used separate synthetic user data, network disabled for the app, and a preseeded official Bun 1.2.23. To expose overlapping requests, the same test wrapper delayed starting Bun by three seconds and recorded each invocation before executing it.

- Baseline [`3c149fc`](https://github.com/JordyNicholas/Intro/commit/3c149fcc115970b25fd25a474941612c7ec1eeb5), DEB SHA-256 `37db6b7d1a5b19c230935f57329577dc24a26815027f808c1a07ccdba899a07d`: two attempts from one Intro launch. One Studio process opened setup; the other logged that it could not bind the port.
- With the startup coordination change, DEB SHA-256 `cbfba4e522f25a51fa5c7a205ec017d6021ca6429f5512b9037d4911b1e48b23`: one attempt under the same delay, and native setup opened. Without the wrapper, setup also opened and the app-local SQLite mirror returned a synthetic preference after stopping and restarting both the shell and Studio server.

This isolates duplicate launch requests; it does not certify a pristine install. At [`e289d23`](https://github.com/JordyNicholas/Intro/commit/e289d2387a004ef65fbc6a6709f042a6e29876a3), the native DEB without `unzip` could download Bun but failed to extract its ZIP. The AppImage build failed during dependency collection and produced no installer. Both remain separate checks. No draft exports, native viewers, Windows installers, or live providers were tested in this comparison.

### Ubuntu WebView export checkpoint: 2026-12-11 (UTC)

The staged Studio payload from [`27191a8`](https://github.com/JordyNicholas/Intro/commit/27191a8f1dab6c1bf16768e75cfbf1cd961e665a) ran with Bun 1.2.23 inside an offline Ubuntu 22.04.5 LTS x64 VM (WebKitGTK 2.50.4). An older unsigned Tauri launcher attached to the separately started Studio server. A synthetic saved application was loaded to isolate the download path from onboarding and launcher behavior.

- **Native download path:** The CV and cover letter each saved a PDF and DOCX from the WebView. Both PDFs rendered as one US Letter page with selectable text. Both DOCX packages contained valid document XML, US Letter page settings, and the expected editable text. The document-specific markers in all four files matched their source drafts. No live provider or personal data was used.
- **Packaged Studio comparison:** The same staged payload passed three Chromium tests on the host: edited English US Letter and Brazilian Portuguese A4 documents survived reopening and exported, and an unsupported Go requirement did not become a claim in either Manual export. The pinned-Bun startup, Manual paste and SQLite restart smoke also passed on the host.

This is a pass for the isolated Ubuntu WebView download path, not for a clean installation of the current candidate. It does not certify the current DEB or AppImage launcher, an end-to-end native import-to-draft journey, Word or LibreOffice rendering, or live-provider output.

### Ubuntu native package checkpoint: 2026-12-11 (UTC)

Built unsigned Intro 0.0.1 from [`49575df`](https://github.com/JordyNicholas/Intro/commit/49575dfce8b22a087e0aab7c3a21bc9bfef99ea3) locally on a Jammy x64 build root, with Bun 1.4.3, Rust 1.100.1, and locked dependencies. Tested in disposable, offline Ubuntu 22.04.5 x64 VMs using WebKitGTK 2.50.4 and fresh app-data directories. The VM preseeded Bun 1.2.23 with bytes matching its official release binary; this did not exercise the first-run download.

- **DEB:** `Intro_0.0.1_amd64.deb` (SHA-256 `4d6f3b8aaab4e2cb75b26251714a03e8f385b0c3f205c10416b4f9a7292c0a65`). Installed after purging the older package. The offline guest supplied the declared Ubuntu `unzip` dependency, and `apt-get check` passed. The bundled launcher started Studio and rendered the landing page and opened Applications in Manual mode. The test could not reliably select the Profile link through the WebView's accessibility interface, so import, Draft, export, and restart were not verified in this run.
- **AppImage:** `Intro_0.0.1_amd64.AppImage` (SHA-256 `758b538d01929063ce39093f12fc314dcaa1c56fb981936bb35b776b0262b63c`). Launched through FUSE, started the packaged Studio, and reached the landing page. No draft or export was attempted on this package.

The packages were not signed, tagged, published, or built through release automation. This does not establish live-provider quality, a clean online runtime download or Windows acceptance.

## Release-candidate checklist

For unsigned installers, follow the [manual unsigned path](../reference/release-checklist.md#demo-without-signing) and verify that signing jobs were skipped. This checkpoint did not use native installers, live providers, signing, tags, releases, or private materials.

Run these against the same candidate build before deciding whether to release. Mark a result `pass`, `fail`, `blocked`, or `not run`; a blocked or untested gate is not a pass. Record separate results for each supported installer and for Manual, replay, and live-provider workflows. Do not tag, sign, publish, or dispatch packaging just to fill this record. Follow the [release checklist](../reference/release-checklist.md) and obtain the maintainer's authorization for those actions.

| Check                               | Pass condition                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Candidate identity                  | Record commit, app version, artifact name and SHA-256, OS and architecture, WebView version, signing status, and whether the runtime is bundled. Check each intended release artifact on its clean supported Windows or Ubuntu target.                                                                                                                          |
| Start and restore                   | In Manual mode, import a synthetic profile, recover a job from pasted text, generate both documents, and make an edit. Close and reopen the app. The application, edit, original paper size, and export controls are still present. Check first-run runtime acquisition on builds that require it; check offline first launch only on a build that promises it. |
| Native files                        | Open the edited PDF in a native viewer and DOCX in Word or LibreOffice. Verify selectable text, reading order, expected A4 or US Letter size, links, editable Word bullets, and page breaks that keep headings and the letter sign-off with the right content. Record the viewer and version.                                                                   |
| Recovery                            | With isolated synthetic data, retry a failed import or save and confirm the last usable draft is preserved. If the target supports restore, verify it separately; otherwise record that limitation. Do not test a destructive reset against a real profile.                                                                                                     |
| Live provider and real applications | Run separately with owner approval. Use one real profile and two or three postings, including paste recovery. Check provider failure or fallback, explicit gaps, factual accuracy, and whether both documents are sendable with minor edits. Do not submit applications as part of acceptance.                                                                  |
| Decision                            | Record remaining blockers, platform or packaging limits, and the rollback path. The maintainer records the go/no-go decision and owns release tags, signing, and publication.                                                                                                                                                                                   |

For each check, capture the date, candidate reference, workflow mode, result, and a short sanitized observation. Keep real profile and posting text, generated documents, URLs that identify the application, screenshots of private data, and credentials out of the repository. Only use synthetic artifacts in public evidence.
