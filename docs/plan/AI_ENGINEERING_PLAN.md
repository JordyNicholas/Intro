# Intro: AI engineering implementation plan

**Approved sequence · December 6, 2026 · AI-first release direction updated December 21, 2026**

**Release direction:** Keep Intro's Review → Fit → Draft workflow and require a working user-selected AI connection for new tailored generation and AI revisions. Users can still review, edit, reopen and export saved work without AI. The approved direction does not change the runtime today; keep Manual generation as the experiment control while qualifying the assisted path. Improve document reading and fact mapping first. Benchmark hybrid retrieval next, then use only approved evidence to generate and revise drafts. Improve URL retrieval last. Ship only what makes real CVs and cover letters more accurate and useful without slowing the installed app unacceptably.

## 1. What is already in place

| Area                   | Verified state                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | What the plan must not assume                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Studio and Fit gate    | The audited implementation baseline is [`00886a9`](https://github.com/JordyNicholas/Intro/commit/00886a9ece52ca4de4afe40b451ad4f46a650237). The UI batch is merged through [#230](https://github.com/JordyNicholas/Intro/pull/230). [#223](https://github.com/JordyNicholas/Intro/pull/223) already requires a complete Fit review before assisted or Manual Draft. [#229](https://github.com/JordyNicholas/Intro/pull/229) preserves a recognized CV outline in Profile Review. | Do not redesign these screens, duplicate the gate, or treat the source/browser handoff as clean native acceptance.                                                                                    |
| Profile and job intake | Current CV/LinkedIn [file upload](https://github.com/JordyNicholas/Intro/blob/00886a9ece52ca4de4afe40b451ad4f46a650237/src/routes/api/profile/ingest-file/+server.ts) sends flattened text to the mapper. Job intake already has paste recovery, an incomplete-description state, and conditional structured `JobPosting` extraction.                                                                                                                                            | Docling is not implemented. A reader swap that still flattens the result won't fix attribution on its own. Don't rebuild the existing URL recovery paths.                                             |
| Tests and exports      | Intro has [held-out Vitest and Playwright coverage](https://github.com/JordyNicholas/Intro/blob/00886a9ece52ca4de4afe40b451ad4f46a650237/docs/testing.md), provider replays, and checks against rendered PDF/DOCX. The small lexical experiment recovered both labeled English examples and one of two PT-BR examples at three selected spans; the overlooked accomplishment used different wording from the posting.                                                            | This is a useful hypothesis for vectors, not proof. Fixed replays and artifact checks do not establish live-provider quality or native performance.                                                   |
| Open work              | [#216](https://github.com/JordyNicholas/Intro/pull/216) and [#217](https://github.com/JordyNicholas/Intro/pull/217) were open at the audit for CV-role and LinkedIn-tenure fixes. [#214](https://github.com/JordyNicholas/Intro/pull/214) and [#215](https://github.com/JordyNicholas/Intro/pull/215) were open at the audit for Ubuntu packaging and Windows console fixes.                                                                                                     | Review and reuse the parser cases; don't silently merge overlapping PRs. Keep the native startup fixes independently reviewable; verify them on clean installs before making native readiness claims. |

This plan extends the [first-release roadmap](https://github.com/JordyNicholas/Intro/blob/main/docs/ROADMAP.md) and [MVP acceptance plan](https://github.com/JordyNicholas/Intro/blob/main/docs/plan/MVP_PLAN.md), rather than replacing them. R1/R9 supply the comparison baseline; R4/R5/R8 carry the intake and evidence work; R6 governs revision; R7 covers trust boundaries; R2/R3/R10 remain regression constraints; R11 is the release gate.

## 2. Implementation sequence

Each numbered step is a reviewable outcome, not a predetermined PR number. Split packaging and security changes from behavior changes. A failed experiment leaves the baseline intact; it doesn't block unrelated work.

### 1 · Freeze the baseline and label the cases (R1, R9)

Run `bun run eval:performance:intake`, `bun run eval:retrieval`, and `bun run eval:documents` at the exact starting commit. Save fixture versions, runtime, model/prompt metadata where applicable, and baseline results. Keep the existing three-span retrieval budget for comparison. Add a held-out EN/PT-BR set with two adjacent roles at one employer, conflicting CV/LinkedIn role dates, a dated certification, a multi-column CV, a scan, and a Deere-style posting with an explicit experience range and a separate senior title. Include a cross-language paraphrase, an irrelevant near-match, and a genuine missing requirement. Use fictional fixtures in the repo; keep real materials private.

**Reader measurement gate:** Verify the scorer before comparing readers. Reordering two roles at one employer must preserve both owners; swapping their achievements must fail even though both strings remain. A changed date must register as a date error, not a different role. Do not infer an owner from dates, bullet text, or position when employer and title do not distinguish the roles. Report missing fields, unresolved owners, and confident errors separately. Keep this test provider-free.

**Exit:** Each case labels the expected field and source/role, evidence IDs per job requirement, permissible claims, and expected recovery or gap. Agree import and retrieval budgets after measuring the packaged baseline; don't invent a confidence or latency threshold.

### 2 · Spike Docling and implement the Base CV mapper (R4, R5, R7, R9)

The [reader comparison](./DOCLING_READER_SPIKE.md) measures this step before wiring a structured mapper or changing the installed default. The [incremental reader prototype](./CV_INCREMENTAL_READER.md) tests preserving native layout and using Docling only for selected recovery pages.

Give the app a `DocumentReader` contract that returns ordered blocks, optional page/geometry anchors, and extraction warnings. Prototype [Docling](https://docling-project.github.io/docling/reference/document_converter/) as a local worker using bounded input, time and output. Preserve structure to the mapper. Compare Docling with the current PDF and DOCX readers using the same fixtures. Use OCR only where needed. Return field-level value, owner and provenance; use low confidence or a critical conflict to route to fallback or Review. Compute overall quality for routing, not as permission to accept suspect fields. Keep current readers and paste as recovery paths. Keep the native startup fixes and the package-size/startup spike separate from the mapper PR.

**Exit:** No labeled critical field moves to the wrong role or section; the existing CV outline and saved edits survive. A default switch requires better field attribution on the problem cases, acceptable cold/warm and installer measurements, and a clean offline scanned-PDF smoke on each supported target. Until then, keep Docling behind a capability/experiment flag.

### 3 · Add the dedicated LinkedIn PDF mapper (R4, R5)

Reuse document reading, not CV field heuristics. Recognize grouped employers, company tenure vs. role dates, sub-roles, and certification metadata across EN/PT-BR exports. Review [#216](https://github.com/JordyNicholas/Intro/pull/216) and [#217](https://github.com/JordyNicholas/Intro/pull/217) for reusable regressions. When sources disagree, keep both source anchors and the current reviewed value, and ask for an explicit resolution. Optional AI verification proposes a narrow correction anchored to the relevant block; it cannot silently overwrite reviewed facts. LinkedIn enrichment must not change the CV outline.

**Date review slice:** A deterministic LinkedIn PDF import pauses on supported date disagreements for a uniquely matched role. Profile Review shows the current profile value and the PDF's value with its file label. Each choice is explicit. The import stays in memory until applied, so discard, reload, or navigation leaves the saved profile unchanged. Apply refuses to replace a profile that changed in another window. This slice does not yet expose page/block anchors or offer dates from AI-normalized imports; the existing assisted merge still retains reviewed role dates.

**Exit:** Role ownership, dates and certifications match labeled fixtures; unresolved conflicts don't become evidence; re-import preserves user edits and legacy records.

### 4 · Establish evidence and requirement contracts; trial retrieval (R5, R8, R9)

Start with **pasted jobs** and reviewed profiles, so crawler behavior cannot mask evidence errors. Preserve source quotes and required/preferred/context classification. Add stable evidence IDs with role and dates, not array positions. Keep exact terms, aliases and date rules separate from semantic scoring. Compare **current context**, **lexical**, and **lexical + local E5-small** on the same cases, provider, and context budget. Benchmark ranked evidence and downstream draft quality first, without changing production Fit verdicts. If hybrid helps, bring candidates into Fit in a separate reviewable slice; Intro's rules and the user's decision still determine coverage.

**Offline contract slice:** The comparison uses stable keys for profile fields and literal posting requirements. Reordering a role or bullet does not change its evidence key. For repeatable text without its own record ID, editing the text creates a new key. Owner and date changes update evidence revisions. Posting classifications are supplied by the labeled fixture and accepted only with an exact range in the same posting revision; they are not inferred here. Profile references point to fields, not to original PDF page boxes. These records are evaluation inputs, not evidence approvals, saved data, or changes to production Fit.

**Ranking benchmark:** The [local E5 comparison](./LOCAL_RETRIEVAL_BENCHMARK.md) recovers one cross-language match but misses a labeled partial result and returns unrelated candidates for genuine gaps. Keep E5 out of the release path pending downstream grounding, actual document quality, and installed performance checks.

**Exit:** Hybrid recovers meaningful misses on held-out cases without increasing false coverage, losing exact matches, or breaching agreed native latency/resource budgets. Otherwise ship the stronger lexical path and leave embeddings off. No embedding or vector-store dependency for tailoring; use lexical retrieval when unavailable or not justified. Index only reviewed role-scoped passages for the active profile.

### 5 · Bind Draft, revisions and exports to approved evidence (R5, R6, R8; R2/R3 regression)

Extend the existing Fit gate to hand Draft a versioned approval snapshot. Plan CV sections and letter paragraphs from supported material. Posting vocabulary can guide wording but cannot support a candidate claim; approved company facts can only support employer claims. Check evidence IDs, ownership, factual values, qualifiers, language, and snapshot freshness before saving. On a rejected rewrite, preserve the existing or deterministic text. Keep revision proposals scoped to the original block and revision and require acceptance. Preserve saved edits, templates, A4/US Letter and both exporters.

**Provider availability contract:** After Fit is resolved, check the chosen provider before allowing new tailored generation or AI rewrite. Missing or disconnected connections point to setup/reconnect. Timeout and cancellation preserve inputs and saved work; rejected output is not applied. Retry is explicit and checks Fit freshness again. Never substitute a Manual draft and report success. Existing integrations remain behind the current provider port; offline review, manual editing, reopening and export do not require provider checks.

**CV-writing pilot:** Use the [pilot fixture and review protocol](./CV_WRITING_PILOT.md) with one shared writing policy and versioned Harvard College and Oxford Traditional editorial guidance. Imported documents and posting text are evidence, not instructions. For each selected template, compare Manual, bounded AI with the shared policy only, and the same bounded AI with its template guide. Hold the CV, posting, reviewed evidence and output limits fixed across all three; use the same provider and configuration in both AI arms. Start with one synthetic reviewed excerpt before running full drafts. Compare the text without engine or template labels first: send as-is, send after minor edits, or rewrite; record the first required change and verify the facts against evidence. Then compare styled exports. Intro retains section order, rendering, and the two-page limit. Report provider fallback separately; it is not an assisted-writing pass.

**Offline approval slice:** Recompute the existing Fit gate against the proposed application and profile, then create a versioned receipt for freshness. Covered and partial decisions reference only literal matched profile evidence and its role and dates; acknowledged gaps carry no evidence. Employer claims have a distinct scope and must already be approved. A revoked employer fact invalidates the receipt without requiring Fit to be redone. The snapshot uses existing Fit terms, which can be edited labels rather than verbatim posting quotes. CV and letter generation now build the snapshot on the server, use its approved employer facts, and return only its receipt. The desk checks freshness against both its current inputs and the saved local state before applying the result. Existing candidate context, Manual rendering, and export are unchanged. Candidate proposal grounding and rewrite receipt checks are separate from generation; the receipt is not authentication or a document revision.

**Exit:** Automated fixtures show no unsupported dates, metrics, or cross-role transfers and no generation/rewrite from stale or unresolved Fit. Real PDF and DOCX exports retain the correct evidence and layout after edit, reload, and re-export.

**Offline candidate selection:** A candidate proposal can select a whole literal passage by reviewed Fit row, evidence ID and revision, section, and owner. Partial passages remain review-only, even when quoted exactly; a gap, edited wording, stale evidence, a different role, or an employer fact cannot serve as candidate proof. This is not a paraphrase evaluator. It does not change provider prompts, Manual layout, or saved documents. A later consumer must render the canonical text in its original scope and keep the deterministic or existing text when a proposal is not accepted.

**Offline CV experience projection:** Generate a bounded menu of literal, supported experience bullets by stable role and reviewed evidence ID. Validate any proposed IDs against a fresh receipt. Selected bullets move forward only within their original role; every existing role, bullet, date and other profile field remains available to the deterministic renderer. Partial matches and employer facts are never ranking choices. This does not change the current provider prompt or template rendering rules.

**Provider CV Experience:** While generating a CV after Fit, Intro offers only numbered, approved experience bullets for ordering in the existing provider request. The response cannot author, translate, or move an Experience bullet to another role; its source wording stays intact. Intro renders canonical role blocks with the selected template; missing or invalid picks use the existing keyword order. Other CV sections, cover letters and Manual retain their existing paths. This does not make the entire draft a citation-verified document.

**Separate letter-proof intent (offline):** A partial Fit decision does not prove the full requirement. An explicit user choice can separately designate one literal, role-owned accomplishment for a cover letter. Bind the choice to the current application, completed Fit receipt, source revision and owning role. A changed note, source or application invalidates the choice. It cannot authorize CV proof or change Fit coverage. Invalid or missing choices leave the passage review-only. This slice only validates the record; it does not store it, add a control, or change the live letter pipeline.

**Scoped rewrite freshness:** Revisions return the same Fit receipt as generation. The desk checks both live and saved approval before preview, then checks the captured posting, profile, and saved draft again when the user applies the proposal. A changed role date or withdrawn employer fact leaves the document unchanged. This does not validate arbitrary paraphrases against the new literal evidence selector.

### 6 · Add DeepEval as a separate quality check (R1, R5, R8)

Use [DeepEval faithfulness](https://deepeval.com/docs/metrics-faithfulness) and [citation faithfulness](https://deepeval.com/docs/metrics-citation-faithfulness) on synthetic EN/PT-BR drafts. Convert Intro's original claim links to numbered references against the approved snapshot without repairing them. Use human-labeled pairs: same text with a right or wrong citation, staging support rewritten as production ownership, and an accomplishment transferred to another employer. Pin judge and rubric versions; report judge disagreements. No private CVs or runtime dependency. Vitest tests ranked evidence and hard invariants; Playwright checks the workflow; exporters are tested separately. The judge is advisory until calibrated and never substitutes for hard checks or human sendability.

**Deterministic baseline:** The [synthetic citation report](../testing.md#draft-citation-report) checks the same sentence against right and wrong references in English and Brazilian Portuguese. It preserves missing citations, keeps partial staging evidence review-only, and reports abstention separately from rejected unsupported text. A faithful paraphrase is labeled semantically supported but rejected by the literal policy; do not count it as a hallucination. The advisory judge comparison remains separate.

**Exit:** A repeatable report makes failures inspectable and shows how the judge agrees or disagrees with labels. Run offline/provider-free deterministic checks independently of DeepEval.

### 7 · Improve URL retrieval last (R4, R7, R9)

Benchmark existing structured `JobPosting` plus visible-text extraction against a bounded local browser reader for public job pages that genuinely need JavaScript. Feed both into the same requirement contract. Compare extraction quality, portability and response time, not just page-fetch success. Keep fetch status separate from extraction, paste and original URL available, and title-only imports out of Fit until a usable description is provided. Public LinkedIn URL retrieval remains best effort; offer PDF or paste rather than bypassing sign-in or access blocks. Scraping is a separate decision from selecting Docling.

**Controlled baseline:** The [synthetic job URL comparison](../testing.md#synthetic-job-url-comparison) found one complementary success for each reader. Keep structured/visible HTTP extraction first and preserve paste recovery. A browser rollout would need evidence that it helps enough public job pages to justify its packaging and runtime cost; no installed or live-site coverage is claimed by this benchmark.

**Exit:** Known public board patterns, ambiguous metadata, unsupported pages, and blocked/timeout cases have clear outcomes. A website's text cannot issue instructions to the app or provider. No browser worker is adopted if existing extraction and paste perform better overall.

### 8 · Verify a release candidate (R7, R11)

Record exact installer builds. Run clean Windows and Ubuntu startup, no extra console, native offline reopen/edit/export, and offline OCR only if advertised. Run the chosen live provider for AI tailoring and prove connection loss, timeout and invalid output preserve saved work without reporting success. Verify the native WebView in both languages and run a private acceptance pass on a real profile and two or three postings, including one paste recovery, the Manual comparison baseline, and live tailored generation. Inspect exported CV and letter PDFs and DOCXs. Browser/source tests are useful but not substitutes for installed checks; Jordy's Windows UI test can wait without blocking baseline work.

**Exit:** No invented facts or cross-entry transfers in the release set, correct files, credible drafts that need only small edits, and an honest supported-platform list. Owner decides what ships, including signing, publication, and any features or security changes requiring approval.

## 3. Final proposed system design

```text
Base CV PDF/DOCX ─► Reader ─► CV mapper ─────────────┐
LinkedIn PDF ─────► Reader ─► LinkedIn mapper ───────┤
Paste / edits ───────────────────────────────────────┴─► Profile Review
                                                  │ accepted facts
                                                  ▼
                                             Evidence items
                                                  │
                               ┌──────────────────┴──────────────┐
                               │ exact + lexical      local E5   │
                               │                   optional index│
                               └──────────────────┬──────────────┘
                                                  │ candidates
Pasted job / public URL → Job reader → Requirements ──► Fit Review
                                                       │ all rows resolved
Approved company facts ────── separate employer scope ─┤
                                                       ▼
                                              Approval snapshot
                                                       │
                                  Bounded live provider proposal
                                                       ▼
                               Validate → Edit/accept → PDF & DOCX
                                          │
                                 Saved drafts remain offline

 Dev/CI only: labeled import, retrieval, Fit, claim and export checks;
              DeepEval reads fictional Draft outputs + original links.
```

### Ownership and persistence

| Record                    | Owner and contract                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source and parsed field   | Local source ID and version; field, raw source anchor, owning entity, value, parse outcome/review state. Optional page geometry where available; keep block references for DOCX or paste. A user correction supersedes the parsed suggestion.                                                                                                                                                                                                                                                   |
| Evidence and requirement  | Stable IDs independent of displayed array order; source and entity refs. Evidence is reviewed, with role/date qualifiers. Requirements retain the posting quote and classification; conflicting or missing qualifiers stay explicit.                                                                                                                                                                                                                                                            |
| Local retrieval cache     | Derived evidence IDs + content hashes + embedding/model/config versions. Index role-scoped evidence, not full CVs or contact details. Upsert changed items, remove deleted/superseded items, and rebuild on incompatible model/config changes. Keep it out of sync, telemetry, general exports and backups meant to carry canonical records.                                                                                                                                                    |
| Fit decision and snapshot | Bind each decision to requirement and evidence revisions. Covered, partial with a note, or acknowledged gap can resolve a row; a gap never becomes positive evidence. Snapshot stores resolved decision refs and only allowable evidence, separated into profile and approved employer facts. Unresolved or stale review holds generation on both server and UI. Relevant changes reopen affected decisions and invalidate in-flight writes, but never delete earlier drafts or exported files. |

### Runtime boundaries

- **Use the existing ports-and-adapters structure.** SvelteKit/Tauri call Intro's TypeScript use cases and Valibot contracts. Document reading, retrieval, providers, and export sit behind ports. Domain rules don't import Python, Bun storage, SDKs, or editor code. LangChain can be an adapter later if a concrete provider integration warrants it; LangGraph doesn't own the workflow.
- **Local means local.** Intro already depends on Drizzle/libSQL, but its [database mirror is opt-in and may be remote](https://github.com/JordyNicholas/Intro/blob/main/docs/design/STACK.md). Use a device-local libSQL file for the derived index, never the configured remote mirror. Start with exact cosine search after proving packaged support; in-process exact search is the fallback for the experiment. If no local model/index is available, use lexical retrieval; no hosted replacement. Browser-only keeps the existing supported path unless local capabilities are separately verified.
- **The AI provider proposes, Intro decides.** Reuse `LlmProvider` and the user's chosen connection. Pass minimal task-scoped context, treat outside content as data, and keep runtime validation authoritative even with provider-native structured outputs. Limit retries to the original deadline and cancel outdated work. Cache only versioned, valid results. Record timings, fallbacks and outcome codes without retaining document text in diagnostics.

## Implementation checkpoints

Keep the reader and retrieval measurements as gates, not rollout decisions. Start the bounded writing pilot with fixed reviewed evidence so intake errors cannot hide writing quality. If the assisted path earns release, implement the provider-required generation and revision states in a separate runtime PR; validate the same path end to end on unseen CV layouts and job-post structures. Capture cold/warm latency, recovery and installed behavior before choosing any new runtime dependency. This approval does not switch runtime defaults, approve security merges, or authorize publication. Docling as the installed default and hybrid retrieval as a product feature are decisions the experiments earn, not assumptions of this plan.
