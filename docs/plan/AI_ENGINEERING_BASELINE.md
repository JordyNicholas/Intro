# AI engineering baseline

**Measured December 6, 2026:** [`main` at `00886a9`](https://github.com/JordyNicholas/Intro/commit/00886a9ece52ca4de4afe40b451ad4f46a650237), Linux x64, Node 24.22.3 test workers, Bun 1.4.3 runner, frozen lockfile. Existing fixtures: `documents-v1`. Expanded fixture: `ai-engineering-v1`. No real profiles, live provider, external judge, or native installer in these runs.

## Before changing readers or ranking

| Command                           | Observed result                                                                                                                                                                                                                                                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run eval:performance:intake` | All ten synthetic Manual cases passed. Across EN/PT cases, text-PDF warm p95 was 4.38–4.47 ms and DOCX warm p95 5.06–6.55 ms (20 warm runs per case). The first text PDF took 74.19 ms; subsequent fixtures in the same test worker are not independent cold starts.                                                              |
| `bun run eval:retrieval`          | Three tests passed. At the same three-span cutoff, lexical retrieved 2/2 EN and 1/2 PT-BR labeled accomplishments. No known-absent requirement was counted as matched. This does not measure semantic retrieval or production latency.                                                                                            |
| `bun run eval:documents`          | Eight tests passed. Two cases × Manual/replay × CV/letter; both PDF and DOCX reopened for scoring. No unsupported claim from the labeled set appeared in the delivered files. All four replay outputs reported an unsupported-claim warning and excluded the flagged material. This does not establish live-provider sendability. |

These are observations, not Windows or Ubuntu installer budgets. For each reader or retriever candidate, rerun with the same versioned fixtures, evidence cutoff, and provider for matched comparisons. Remeasure on clean installed builds before deciding a default.

## Additional benchmark cases (not pass/fail requirements for the old reader)

Run `bun x vitest --project release-eval --run src/lib/eval/held-out/ai-engineering.eval.ts`. It sends actual PDFs through the Manual upload handler, records labeled field outcomes, and asserts transport, routing, and recovery independently of accuracy.

- The fictional Portuguese Base CV preserves the education-before-experience outline, but the current reader misattributes the two roles written as dated employer lines with titles on the following line. Both single-column and two-column versions exercise this case.
- The companion LinkedIn PDF gets both role dates and accomplishments and the dated certification, but fails employer attribution on the grouped-tenure layout. Gold labels distinguish the earlier role's January vs. February start across the two files; the conflict is a future Review assertion, not silently resolved by the benchmark.
- An image-only PDF generated from the fictional raster fixture has no text layer. Current Manual intake reports `empty_text`, with paste recovery. Test the Docling offline OCR candidate against the visible name, role, date range, and accomplishment on this image.
- The paired English posting labels 0–5 years separately from the Senior title. Portuguese evidence about staging releases is a useful **partial** match for production ownership; a standalone tool mention is not proof of ownership. Kubernetes is a genuine gap. The labeled Draft examples separate supported wording from an invented responsibility and a fact transferred to the wrong role.

The next comparison should add exact source/block attribution for the structured reader, expose the role-date conflict in Review, and compare the reader candidates' field outcomes before any installed default changes. Later retrieval and Draft comparisons should consume the same evidence and claim labels. Do not treat an eval process passing as proof that the tracked accuracy gaps are fixed.

### Follow-up: grouped employer tenure in LinkedIn PDFs

The dedicated LinkedIn PDF mapper now ignores a standalone employer tenure label between the company and the first role title. It reads role dates only from their own date ranges, retains the employer when the role that follows does not repeat it, and switches when the next employer is explicitly present. Synthetic unit coverage checks English and Brazilian Portuguese tenure, including a month-only label. The existing paired PDF eval now requires both LinkedIn roles, their own dates and accomplishments, and the labeled certification issuer and date to survive the upload handler. This incorporates the case reported in #217 on the current baseline; no parser or merger for a LinkedIn URL is involved.

The CV and LinkedIn files still enter independently. The earlier role's January versus February 2021 disagreement remains a fixture for a separate enrichment/conflict step, not evidence that automatic conflict handling has shipped. An actual private LinkedIn export and installed-app run have not been validated here.

### Follow-up: deterministic LinkedIn date review preview

The offline preview compares a dedicated LinkedIn PDF import with an already reviewed profile. It looks only at unique, exact employer/title matches and compares only date precision both records have. In the paired synthetic case, February 2021 is a source-labeled alternative to the reviewed January 2021 value for the earlier role. The later role, reviewed dates and accomplishments, and education-first CV outline remain intact, and reimport does not add duplicate roles or evidence. The provisional alternative is outside `Profile` and not available to evidence consumers. The current value is anchored to the reviewed role, not claimed to come from a particular line of the CV; the alternative has an imported role reference and filename, not yet a PDF page or box.

This is an offline helper and test, not a production review flow. The eval first uploads both synthetic PDFs and explicitly models the user correcting the Base CV rows in Review. No upload route, stored schema, Fit behavior, or provider behavior changes. The next step is an explicit choice in Profile Review, with cancellation, stale-value protection, and coverage for saved edits.
