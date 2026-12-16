# Testing — Intro

Unit tests (Vitest node), component tests (Vitest browser / Chromium), and Playwright e2e. No live network and no personal data in fixtures — use synthetic names (`Jane Doe`, `Acme Cloud`, `example.com`).

E-F2a structured `tailor_cv` contract fixtures live under `src/lib/eval/`: 3 synthetic histories × 3 job posts, hand-written cassettes keyed by `step` + `promptHash`, a replay-only cassette `LlmProvider`, mutation cases with legitimate siblings, and eval-only `jd_vocab_leak` / `lang_mismatch` checks. They run in the existing Vitest `server` project (`bun run test`). Synthetic fixtures only, no PII. E-JobSpec extract tests (`src/lib/job/extract-job-spec.test.ts`, `src/routes/api/job/spec/server.test.ts`) are also deterministic mocks — no paid API calls.

E-JobSpec eval fixtures (`src/lib/eval/jobspec-*.ts`, `fixtures/jobspec-posts.ts`): 8 PII-free posts (PT-BR + EN, junior/mid/senior/staff, backend/product/data/platform, plus bullet-less, mixed-language, long, and prompt-injection). Golden `extract_job_spec` cassettes, failure cassettes (`malformed_json` / `schema_invalid` / invented requirements / wrong language / injection leak), payload checks (schema, grounding, language, injection), and the #108 invariant that a CV claim backed only by JobSpec is not `supported`. Mutation cases include a legitimate sibling; false-positive count is asserted. `#112` strips injection lines before LLM grounding, so a leak cassette must not put those needles in the merged spec. Letters follow the CV rule: JobSpec vocabulary never supports a fact, so a JobSpec-only skill sentence is dropped.

## How to run

```bash
bunx playwright install chromium   # once, for component + e2e
bun run test                       # unit (server project)
bun run test:component             # Svelte component tests (watch)
bun run test:component -- --run    # CI-style
bun run test:e2e                   # Playwright, including route axe
bun run check
bunx prettier --check .
bunx eslint . --max-warnings 0
```

CI (`.github/workflows/ci.yml`) keeps the six jobs: **format**, **lint**, **typecheck**, **test**, **build**, **e2e**. Component tests run in **test**; route axe runs in **e2e**.

## Job URL recovery

`src/lib/job/fetch-page.test.ts` simulates deadlines during the response headers, body, and script fallback. The intake API tests check that a timeout reaches the caller and survives assisted extraction from pasted text. `e2e/job-intake.spec.ts` exercises the wizard's retry and paste copy in English and Brazilian Portuguese, then reloads the recovered draft to check the visible timeout reason. It also changes a posting URL while import is pending and verifies the obsolete result cannot replace the new input or reach the restored draft.

The shared page reader stops at the decoded HTML or script byte limit rather than treating partial text as a complete posting. Tests verify UTF-8 split across chunks, normal small downloads, alternate script recovery, and the wizard’s localized paste action after a page exceeds the import limit.

The intake tests also distinguish reachable pages from usable descriptions. English and Brazilian Portuguese fixtures cover sign-in and navigation copy, posting metadata without duties, genuinely short descriptions (including three-word duties and qualifications), and paste recovery. A company bio in embedded organization metadata does not count as a job description. Structured posting fixtures cover a single vacancy in a graph, title-only data, malformed data, and ambiguity between multiple vacancies. Confirm unfamiliar posting layouts with controlled fixtures before widening the heuristic.

Assisted-intake route tests reject malformed or oversized provider responses. Deterministic extraction preserves the recovered text, its source, and the original fetch reason.

## AI engineering benchmark sequence

Use the [approved implementation plan](./plan/AI_ENGINEERING_PLAN.md#2-implementation-sequence). Record the commit and runtime for intake, retrieval, and delivered-artifact comparisons. Keep the existing three-span lexical baseline for comparison and split-field/role attribution from evidence ranking and emitted claims. Verify installed OCR separately from source tests. DeepEval is an optional advisory check on fictional drafts, using their original claim links; it does not replace deterministic checks.

### Draft citation report

Run `bun x vitest --project release-eval --run src/lib/eval/held-out/draft-grounding.eval.ts` (also included in `bun run eval:documents`). The `synthetic-draft-citations` JSON lines record the fixture version, language, numbered reference table, original link, claimed role and requirement, and separate meaning labels and literal-policy outcomes. A bad link stays bad even when another passage would support the text; a missing link has no number. Preserve these inputs when comparing a future DeepEval judge rather than replacing a citation with a nearest match. This baseline uses fictional data only and never calls a provider.

#### Optional local judge

`python scripts/eval/draft-judge.py` prepares the 22 built-in synthetic cases without model dependencies. `python scripts/eval/test-draft-judge.py` checks the adapter. To judge them, install `scripts/eval/draft-judge-requirements.txt` in a separate Python environment and point the runner to an existing local GGUF:

```sh
python scripts/eval/draft-judge.py --model /path/to/local-model.gguf --paired-only
```

Omit `--paired-only` for the full set. The runner uses [DeepEval Faithfulness](https://deepeval.com/docs/metrics-faithfulness) and [Citation Faithfulness](https://deepeval.com/docs/metrics-citation-faithfulness) separately, with an in-process [llama.cpp Python model](https://llama-cpp-python.readthedocs.io/en/latest/api-reference/). It passes no labels to the judge, disables telemetry, and rejects Python network calls during scoring. An uncited claim has no citation score; abstentions have neither score. The JSON records the model hash and rubric, disagreements and errors separately. These results are advisory, not a release gate.

**First paired calibration (2026-12-07):** On cloud Linux x86-64 with Python 3.12 and four CPU threads, [Qwen2.5-1.5B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) evaluated the same right-link/wrong-link sentence in EN and PT-BR. The GGUF SHA-256 was `6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e`. With DeepEval 4.3.7 and llama-cpp-python 0.3.38, the four claims produced eight scores in about 94 seconds of scoring:

| Metric                | English    | Brazilian Portuguese |
| --------------------- | ---------- | -------------------- |
| Faithfulness          | 2/2 agreed | 2/2 agreed           |
| Citation Faithfulness | 1/2 agreed | 1/2 agreed           |

The citation metric rejected both wrong links, but also falsely rejected both correct links. In Portuguese it said the source omitted 20% even though the source explicitly included it. This model should not be used as a gate. The full 22-case corpus and stronger judges remain unmeasured in this calibration; agreement on these pairs is not a quality claim for real drafts.

## Profile import attribution

Profile normalization fixtures check that optional AI cleanup preserves parsed work and education entries, including their IDs, dates, and accomplishments. A provider reply cannot create new history when no parser entry supports it or move evidence between similar roles.

## Manual document artifact baseline

`e2e/generate-export.spec.ts` uses the real Manual generation and download controls with synthetic English (Harvard, US Letter) and Brazilian Portuguese (Brazilian templates, A4) applications. The test opens the downloaded PDF to check page dimensions, page count, and extractable text. It checks the downloaded DOCX package for the same document facts and the expected page settings in `word/document.xml`. It checks the same geometry and edited text after changing the selected models and reopening the application. The fixture has no live provider or personal data. An English regression checks a required Go gap alongside supported TypeScript: Fit accepts only a gap decision for Go, and the downloaded Manual CV and letter preserve the candidate's actual experience without claiming Go in either PDF or DOCX.

The Fit unit suite also checks working-hours requirements in English and Brazilian Portuguese. An elapsed-time achievement or past schedule does not prove current availability. A language level alone leaves a combined language-and-schedule requirement partial; an explicit current statement can support a standalone matching schedule.

The Manual letter endpoint test holds the profile, company, title, and template fixed, and changes only the reviewed requirements. It checks the matching role and original metric in both downloads, and that Partial or Gap evidence cannot supply a proof paragraph.

The English CV's DOCX test checks that its role date uses a right-aligned tab at the text margin, including after edits and reopening. For a native renderer check, open the exported file in Word or LibreOffice with two employer names of different lengths. Their dates should meet the same right margin.

The English and Brazilian Portuguese CV downloads also check native DOCX list items before and after editing. `src/lib/cv/export.test.ts` verifies that those items reference a bullet definition with a hanging indent and that a glyph typed in a plain paragraph stays part of the text.

`src/lib/export/pdf.test.ts` checks long unbroken URLs on a US Letter cover letter and an A4 CV, including a URL long enough to span pages. It checks the text bounds used by PDF and print, then opens the PDF and verifies that the full text can be extracted across those line breaks.

The same suite checks a CV with room for a heading at the bottom of a page and too little room for the first entry. It verifies that both appear on the next PDF page and checks the DOCX paragraph's keep-with-next setting. For native verification, use a long CV in Word or LibreOffice and confirm a section heading stays on the same page as its first entry.

The DOCX regression checks that CV role details stay with the first achievement and leave later bullets free to flow across pages. The Manual browser tests check that the exported role retains this pagination setting after editing and reopening.

The PDF regression checks a letter with room for the sign-off at the bottom of one page and too little room for the name. Both lines move to the next page at normal line spacing. The Manual browser tests verify that the DOCX sign-off uses a line break in a single paragraph before and after editing. In Word or LibreOffice, add body text until the sign-off reaches a page break and confirm it stays with the name.

`src/lib/letter/export.test.ts` opens the DOCX package and checks the name and body type sizes, line spacing, and paragraph gap for brief, concise, and standard letters. The brief and concise cases use stored draft settings that differ from the HTML to check which setting wins.

`src/lib/export/docx-links.test.ts` checks the hyperlink targets, displayed addresses, and surrounding punctuation in CV and letter DOCX packages. The PDF suite checks the positions of address annotations and verifies that all wrapped fragments share the full destination. The Manual browser tests check contact links in both formats after editing and reopening. For native verification, open a synthetic export in Word, LibreOffice, or a PDF reader and inspect a contact link's destination.

Run the baseline with `bun run test:e2e e2e/generate-export.spec.ts`. See the [MVP acceptance plan](./plan/MVP_PLAN.md) for private live-provider and real-application evaluation.

The Yale OCS regression generates a CV-only application, edits an achievement, and reopens the desk before downloading PDF and DOCX. It checks US Letter geometry, experience before education, the leadership section, and whether the edited Word bullet is still an editable list item. This covers Intro's Yale-inspired CV; Intro has no Yale letter model.

The Oxford regression (`e2e/reference-layouts.spec.ts`) exports both edited and reopened Oxford Traditional drafts from the built app. It checks A4 and model margins, the CV's education-first reading order and right-aligned dates, and the letter's unnamed-recipient close with the signature on the next line. It also verifies that rich-text heading formatting never adds literal asterisks to the applicant's name. The layout checks are inspired by [Oxford's CV guidance](https://www.ox.ac.uk/careers/careers-guidance/job-search-and-applications/writing-applications/cvs) and [cover letter guidance](https://www.ox.ac.uk/careers/careers-guidance/job-search-and-applications/writing-applications/cover-letters), not copies of their samples.

The same test runs the Stanford Career models against the [Stanford reference](./models/Stanford-Resume-and-Cover-Letter-Examples.pdf). It checks the pair’s US Letter page size, wider margins, education before experience, and a letter with an opening, work evidence, a request to discuss the role, and the typed signature. No sample text is reused.

The Europass-inspired CV and its motivation letter are also downloaded after editing and reopening. The regression checks A4 dimensions and margins, work experience before education, language skills before personal skills, no invented proficiency level, and the letter’s closing blocks. These are Intro's templates, not official Europass documents.

## Core CV workflow by model

`e2e/cv-workflow-by-model.spec.ts` runs twelve independent Manual journeys: one per curated CV model in EN and PT-BR. Each case uploads a synthetic PDF with a real heading/role structure, pastes the same job requirements, reviews Fit, generates, edits and reopens a draft, and downloads both formats. The cases share the same assertions for source ownership, the unsupported requirement, and draft persistence. Paper size and section order follow the selected model. The short fixture should fit one PDF page; this does not certify editing or pagination for longer real CVs.

Run every model or filter just one model by its Playwright group name:

```sh
bun run test:e2e -- e2e/cv-workflow-by-model.spec.ts
bun run test:e2e -- e2e/cv-workflow-by-model.spec.ts --grep "Oxford Traditional"
```

Keep personal acceptance documents out of the repository and test reports.

## Assisted document artifact baseline

The same spec replays hand-written responses through a loopback Ollama-compatible endpoint. The built app performs company briefing and both generation requests through its normal provider adapter. The English and Brazilian Portuguese cases verify that both downloads retain the candidate’s evidence and the selected page size. A posting-only skill is removed from the CV, and a fabricated metric is removed from the letter. The Playwright report attaches the replay model, language, template IDs, prompt versions and hashes, and warning categories.

Run `bun run test:e2e e2e/generate-export.spec.ts --grep 'Provider replay'` for the assisted cases. The replay measures what Intro delivers with fixed responses. Live model quality and editorial sendability remain private release checks.

Sparse-profile Manual letter checks read the exported PDF and DOCX in both languages. The letter names the vacancy, makes one invitation to talk, and does not imply a CV is attached or claim unsupported work history.

The multi-role Manual letter check verifies that each employer and date range appears with its own accomplishment in both exports.

The bilingual CV recovery cases replay a faithful rewrite that claim checks reject. PDF and DOCX retain the original profile accomplishment and generation still reports the rejection. `src/lib/eval/grounding-fixtures.test.ts` covers the same recovery in the generated HTML.

## Held-out document quality

Run `bun run eval:documents` when comparing generation changes after tuning. The separate Vitest project uses an English early-career applicant and a Brazilian Portuguese applicant with six prior roles. Manual generation and hand-written provider replies use the same profile and posting for each case. The production exporters create PDF and DOCX buffers, and the evaluator scores the text read back from both files.

The JSON lines report retained and omitted evidence, unsupported claims, language, PDF page count, required and preferred terms, and the applicable provider and prompt metadata. The requirements report records presence in the profile and in the document. Separate evidence checks record whether a relevant accomplishment made it into the file. Save the report with the output of `git rev-parse HEAD` when comparing runs.

`INTRO_REQUIRE_CLEAN_DOCUMENTS=1 bun run eval:documents` requires zero unsupported claims in the delivered texts. The default command verifies the named baseline findings and fails when they change. The English replay letter keeps both supported examples and excludes the invented metric. The Portuguese Manual letter now keeps both relevant accomplishments with their employers. The evaluator requires these examples in both file formats. Use the private release checks for live model quality and editorial review.

### Synthetic generation and export timings

Run `bun run eval:performance` on a quiet machine. It emits one JSON row per language, Manual or replay mode, and document type. Each row reports the first measured invocation and p50/p95 (nearest rank) from 20 immediate repeats of the actual generation, PDF, and DOCX functions. The first row starts in a fresh test worker after imports; later rows share that worker and are not independent cold starts. Run the command again for another process-first sample. Do not use the numbers as wall-clock targets in CI.

The benchmark reopens both generated files and checks that they contain the fixture identity. File inspection is outside the timing windows. Manual is expected to make no provider calls and is not a fallback. Replay expects one in-process tailoring call per run; prompt bytes are the UTF-8 sizes of message contents before transport, not token counts. Output contains only fixture identifiers, environment labels, counts, and timings. It does not print fixture text, prompts, or documents. The test does not measure application startup, browser downloads, live providers, or native performance.

### Synthetic intake timings

Run `bun run eval:performance:intake` separately on a quiet machine. It uses the same two language fixtures to call the actual Manual handlers for profile paste, DOCX and text-based PDF upload, job paste, and job paste after a simulated immediate URL timeout. Every profile must retain the original identity and work history, and each posting must return its original text and expected source. The runner rejects outbound fetches.

Each JSON row records fixture and environment identifiers, input bytes, the first invocation, and p50/p95 from 20 subsequent invocations. Text input bytes are UTF-8; File input bytes are the archive or PDF size, not multipart wire size. PDF rows also report page count. Timings include handler body decoding, extraction, and response creation. Request construction, generating synthetic files, and checking the response are outside the timing window. Successful runs log no personal data, response text, or prompts.

In two Linux x64 / Node 24.22.3 runs on the `7b5ab8f` runtime, warm p95 was about 3–6 ms for PDF and 4–7 ms for DOCX. The first PDF import in a fresh worker was about 69–74 ms; repeat before judging a regression, because fixture order and parser initialization affect first readings. Both the one-page English PDF and the two-page Brazilian Portuguese PDF retained their source roles and accomplishments. This is an offline baseline, not a user-facing target. Scanned or multi-column PDFs, real network and provider latency, browser upload, and native performance are not measured. The timeout case excludes waiting on a page.

### Synthetic job URL comparison

Install the project's Playwright Chromium with `bun x playwright install chromium`, then run:

```sh
bun x vitest --project document-perf --run src/lib/eval/held-out/job-url.perf.ts
```

Set `INTRO_JOB_BENCH_CHROMIUM` only to use an existing Chromium executable. The opt-in benchmark uses a loopback server with fixed synthetic pages and assets. It is not a crawler and accepts no job URLs. The existing HTTP reader and a rendered-text Chromium comparator feed the same deterministic description check, role mapper, and JobSpec requirement mapper. The browser gets a fresh context per sample; only fixed fixture paths are allowed, and readiness uses a fixture-specific marker, not a general site selector.

On Linux x64 (Node 24.22.3, Chromium 153.0.8010.12), both readers recovered the exact title and required lines for visible Portuguese text, a page with conflicting structured records but valid visible text, and a page with posting prose in a JavaScript bundle. HTTP alone recovered a metadata-only posting with a full structured description; Chromium alone recovered the fixture that fetched its description and rendered it after load. Neither counted the title-only page, the 403, or the page that never rendered as a usable posting. The actual ingest handler's paste fallback recovered all four cases supplied with pasted copy, retained the URL and failure reason, and returned the exact role and requirements. Without pasted copy, the title-only control returned no description.

The HTTP reader's successful loopback cases took about 1–3 ms at warm p95; Chromium's successful cases took about 60–90 ms at warm p95, plus a separate ~0.33 s launch. The missing render marker exhausted the 300 ms wait. Each p95 is from 20 readings of a single fixture after its first reading; timings include deterministic mapping and, for Chromium, context setup and disposal. Paste recovery reports one local handler round trip per case, not the time a person takes to paste. These timings do not measure public sites, anti-bot behavior, or installed desktop performance. Keep HTTP first and paste available. This result does not justify shipping a browser reader or changing LinkedIn URL intake.

### Offline evidence selection

Run `bun run eval:retrieval` for the fixed English and Brazilian Portuguese document fixtures. Compare the full set of profile evidence spans, the first three spans in profile order, and up to three spans selected using existing fit-map matches. Lexical selection considers required terms first, prefers an accomplishment over a standalone label, and ignores partial matches. A selected accomplishment keeps its original employer, role, dates, and evidence path.

The JSON reports recall and precision against a small set of labeled accomplishments, match counts for known absent requirements, and UTF-8 bytes of the serialized selection. An unlabelled result is not necessarily irrelevant, and these sizes are not production prompts or token counts. The full set is an evidence reference, not a replay of the current generation pipeline.

On these two fixtures, the first three spans recovered neither labeled accomplishment in either language. The lexical method recovered both English accomplishments (516 bytes vs. 1,168 for the full set) but only one of the two Brazilian Portuguese accomplishments (614 bytes vs. 9,648). It missed a process-improvement example because its wording had no exact posting match. No absent requirement was accepted in these fixtures. Keep the current production context until a larger evaluation also shows that delivered drafts retain useful examples. This experiment uses no provider or embeddings and changes no runtime behavior.

## Component tests

The draft evidence panel tests cover supported terms missing from the draft, draft mentions with no profile support, and updates after editing. Matching draft wording is not a factual endorsement.

When an assisted letter puts a recognizable application opening after another paragraph, Intro keeps the basic letter rather than guessing how to reorder it. Offline browser replays verify the resulting opening, evidence, and sign-off in the downloaded PDF and DOCX in both languages.

Assisted letter tests allow the exact posting role in the opening without one isolated trailing remote or hybrid badge in English or Brazilian Portuguese. The comparison does not remove specializations or seniority, accept a different role, or translate the title. The stored posting and Manual letter keep the original title.

The shared CV and letter editor test moves the selection while a rewrite is running. The response must leave both passages unchanged. The same component tests compare the original with the proposed text, check that a proposal does not save before acceptance, and cover dismiss, stale selections, formatting, and undo.

The revision API tests send malformed, multiline, fenced, and oversized provider responses. The API returns the original passage and a redacted validation outcome without creating a proposal.

Files: `src/**/*.svelte.{test,spec}.ts`. They run in **Vitest browser mode** (Playwright Chromium), not jsdom.

Why browser mode: Svelte 5 runes, real keyboard, and axe-core need a document Chromium already used by e2e. The previous `vite.config.ts` already excluded `*.svelte.test` from the node project — this repo adds the matching **client** project instead of jsdom/`@testing-library/svelte`.

Render with `vitest-browser-svelte`. Layout-owned context (studio language) uses the test-only `src/lib/testing/StudioLangHost.svelte` wrapper. Example: `src/lib/components/studio/ThemeToggle.svelte.test.ts`.

Shared axe helper: `src/lib/testing/axe.ts`. It fails on `serious` / `critical` and prints **rule**, **target**, and **help**.

When a component test scans a wizard step after navigation, wait for the pane animation to settle so axe measures the final contrast. Motion and focus still have their own assertions.

## Route axe (Q-F0-4)

Versioned list: `src/lib/testing/axe-routes.ts` (`AXE_PAGE_ROUTES`). Playwright walks each route in light and dark (`e2e/axe-routes.spec.ts`). Studio pages seed the existing **Manual only** session plus a Jane Doe fixture — no API key. The new-application wizard is also scanned at **414×896** (`AXE_WIZARD_NARROW_VIEWPORT`).

`/api/*` is listed in `AXE_EXCLUDED_SURFACES` (JSON handlers; LLM routes stay on unit tests + Manual e2e).

### Add a route

1. Add the `+page.svelte` as usual.
2. Append a row to `AXE_PAGE_ROUTES` (`id`, `path`, `file`, `setup`, `readyHeading`, `themes`).
3. If the page needs the studio session, use `setup: 'manual-studio'` and extend `axeManualStudioState` with synthetic data only.
4. If it is not a document UI (API handler, **dev-only harness**, etc.), add `AXE_EXCLUDED_SURFACES` instead. An exact `+page.svelte` glob is kept on disk and dropped from `AXE_PAGE_ROUTES`.
5. `src/lib/testing/axe-routes.test.ts` fails when a document `+page.svelte` is missing from `AXE_PAGE_ROUTES`.

Dev-only visual grid (U-F0-7b) + Linux PNG baseline (U-F0-5): [`reference/visual-harness.md`](./reference/visual-harness.md) — `/dev/harness` while `bun run dev` is running; 404 when `!dev`. Two workflows: **e2e** compares; **baseline-regen** (`workflow_dispatch`, maintainer only) writes only the `*-linux.png` the Linux job changes, never on `main`. Local: `bun run test:e2e:visual:update` on Ubuntu 24.04, then review the PNG diff. Contact sheet: `bun run test:e2e:visual:sheet`. Screenshot knobs: `maxDiffPixels: 64`, `maxDiffPixelRatio: 0.002` (Playwright 1.63 uses `Math.min` of the two), and pixelmatch `threshold: 0.1`.

### Register an axe exception

Do **not** change product UI in a QA-infra PR. If a route fails `serious`/`critical`:

1. Re-run the failing spec and copy each axe `target:` line (exact `node.target` string).
2. Add a named row to `AXE_ROUTE_EXCEPTIONS` in `src/lib/testing/axe-routes.ts`. **`selector` is required** and is compared node-by-node (string or list). A new node of the same rule/route that is not listed fails. A selector with no matching node is an orphan and also fails.

```ts
{
  id: 'QA-AXE-001',          // follow-up id
  ruleId: 'color-contrast',  // axe rule
  routeId: 'landing',        // AXE_PAGE_ROUTES.id
  theme: 'dark',             // optional; omit = both themes
  selector: '.hero a.cta',   // exact axe target, or string[]
  reason: 'why it stays and who owns the fix'
}
```

3. Cite that id in the PR. Do not waive a whole rule on a route.

There are no current route waivers. The setup connection choices pass as a native list, and template preview buttons are named separately from their paper illustrations.

Harness grid (`HarnessGrid`, U-F0-7b): no current waivers. `QA-AXE-004` (LetterEditor name) and `QA-AXE-005` (BusyBar name) were fixed in U-F0-8; M3 tokens + Uno cleared the dark-theme contrast waiver (QA-AXE-006). Selectors are `[data-harness-cell]` (no `.svelte-xxxx`). Remaining follow-up U-F0-8 — see [`reference/visual-harness.md`](./reference/visual-harness.md#grid-accessibility-u-f0-8).

`/dev/harness` is excluded (`dev-harness` in `AXE_EXCLUDED_SURFACES`). Usage: [`reference/visual-harness.md`](./reference/visual-harness.md).

### CV length and shortening

The shared CV export limit is two pages; a model can still prefer one. PDF and
Print count the actual rendered Intro pages. DOCX uses that same preflight; an
editable document can repaginate in Word or LibreOffice, so the release check
also opens DOCX files in an editor. Keep sample CVs private and run the six-model
EN/PT-BR matrix before treating the cap as verified for a real profile.

To check the recovery path, extend a saved draft until it exceeds two pages,
then request an export. Intro should leave the original draft unchanged and
offer editing guidance. With AI connected, select a long bullet and use
**Shorten**. The suggestion must keep figures, responsibility and supported job
terms, and may only change the draft after the user applies it.
