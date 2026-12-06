# Intro first-release implementation prompt

Copy this entire file into the implementing agent’s task. Give the agent the slice ID and narrow outcome if you have already chosen one.

## Mission

You are working on **Intro**, the open-source desktop-first application studio at **JordyNicholas/Intro**. A job seeker builds a reusable profile, supplies a vacancy, chooses a CV, cover letter, or fit map, reviews evidence, edits the draft, and exports DOCX or PDF. Intro uses SvelteKit and Svelte 5, TypeScript, Bun, Tauri 2, Valibot, TipTap, Material 3 and UnoCSS, and an optional Drizzle/libSQL mirror. `legacy/letter-studio/` is an archived Next.js sample.

Deliver the assigned outcome from [the roadmap](../ROADMAP.md). The release test is a real user producing a credible CV and cover letter that they would send after small edits. The owner reported that current drafts still invent facts and that both document formats miss the design quality of the reference materials. LinkedIn URL intake is often limited by access controls. The owner wants visible recovery, safer small AI edits, a stronger evaluation suite, careful study of retrieval and embeddings, and a studio with clear color identity, responsive layouts, and visible motion.

### Authority and PR scope

1. Read the user’s latest request, all applicable `AGENTS.md` files, [CONTRIBUTING](../../CONTRIBUTING.md), the [roadmap](../ROADMAP.md), and the relevant linked source and ADRs. Reconcile current code and open PRs with the baseline. Treat this document as a handoff for assigned work.
2. Use one atomic PR per independently reviewable outcome. Keep its code, relevant tests, user copy, docs, and migrations together. Exclude unrelated changes. If an assigned item spans multiple mergeable outcomes, open separate PRs in dependency order and explain the order in their descriptions.
3. The owner permits merging ordinary changes without asking, after relevant verification and repository checks pass. **New features, security updates, and other major or contract-changing changes require explicit owner approval to merge.** This includes material workflow or branding changes, new remote processing, and substantial persistence or deployment decisions. Never bypass branch protection, review requirements, or CI.
4. Keep real CVs, job-search materials, identifying logs, secrets, and exploitable security findings out of issues, public PRs, commits, screenshots, cassettes, and attachments. Use the [private reporting channel](../../SECURITY.md) for sensitive security findings. Use synthetic data and controlled services for tests.
5. Product documentation is English. Preserve user-facing English and Brazilian Portuguese, localized examples, original source references, and stable identifiers. Update matching docs in the same PR when behavior changes. Follow current Markdown patterns and use the documentation index when adding a canonical guide.
6. Leave tag, installer-signing, publishing, credentials, and real-profile acceptance to the owner unless given separate authorization. Report a brief of each completed PR, its status, and its URL. State any verification or approval still open.

### Take over a slice

1. Confirm the repo, clean or preserve any existing edits, and record the exact starting commit. Open the actual route once when practical. Read the smallest relevant implementation and test paths in the map below. Identify which inputs and older stored data are affected.
2. Write a pass/fail scenario before changing code. Include at least one negative case if the behavior touches evidence, data, asynchronous edits, export, or provider failures. For a bug, reproduce against the baseline and keep real inputs private.
3. Implement one behavior through existing entry points. Prefer a small extraction of shared logic when two consumers require the same contract. Keep source-specific behavior where it matters. Use a migration or compatible read before changing a persisted shape. Plan cancel, retry, stale-response, and partial failure behavior.
4. Verify focused tests, then the relevant repository checks. Inspect actual output when the user’s result is a file. Document changed behavior and measured limits. Compare the final diff to the acceptance case, check the PR scope and current base, and merge only if the authorization rule allows it.

## Baseline and module map

The audit was at `4d7c7c162ccffa3974ee5221b192420a27fe8525` after #141 and #143. Recheck these observations against the current branch.

- `src/routes/app/applications/new/+page.svelte`, `src/lib/components/ApplicationWizard.svelte`, and `src/lib/job/wizard-{draft,state}.ts` own the resumable wizard and gating. `src/routes/api/job/ingest/+server.ts`, `src/lib/job/fetch-page.ts`, and the `extract*` modules own intake and extraction. `src/lib/job/ingest-outcome.ts` defines the source and AI assistance shown in the wizard. Title-only recovery skips AI extraction.
- `src/routes/app/profile/+page.svelte` and `src/lib/profile/` own file, paste, and web import. Profile provenance comes from the parsers, merge logic, and `profile/evidence.ts`. `domain/application.ts` owns persisted JobSpec, application language, approved facts, draft HTML, and enabled outputs. Preserve compatibility for older stored records, legacy language aliases, wizard drafts, and optional `fit`.
- `src/lib/ai/prompts/` owns prompt assembly. `domain/ai-connection.ts` and `ai/registry.ts` own the provider seam. `ai/schema-repair.ts`, `ai/with-json-repair.ts`, and `ai/generation-trace.ts` describe current repair and diagnostics. CV and JobSpec already exercise the step-level runtime validation path.
- `src/lib/job/brief-company.ts`, `src/lib/cv/tailor.ts`, `src/lib/cv/tailor-schema.ts`, `src/lib/letter/tailor.ts`, and `src/lib/ai/allowlist.ts` own briefing, deterministic fallback, and checks. Some shared generation contract code still resides under `cv`. `fit/fit-map.ts` and `job/requirement-coverage.ts` both examine the profile and use distinct matchers.
- `src/routes/app/applications/[id]/+page.svelte` orchestrates the desk. `LetterEditor.svelte` is the shared TipTap editor. `src/routes/api/revise/+server.ts` delegates to `ai/revise.ts`. The baseline applies returned text to the currently active selection. The editor also serializes HTML without the generated template metadata used by export.
- `src/lib/cv/build.ts`, `src/lib/letter/build.ts`, `src/lib/export/{doc-chrome,paper,html-lines,pdf}.ts`, and `cv/export.ts` / `letter/export.ts` own the rendering paths. `templates/SCHEMA.md` governs curated prompt materials. `docs/models/` houses source guidance. Code owns typography, positioning, page size, and export.
- `profile/store.ts`, `job/store.ts`, `ai/connection-store.ts`, `ai/secret-vault.ts`, `db/mirror-client.ts`, and `routes/api/sync/+server.ts` own storage. `src-tauri/` and `scripts/` own desktop startup and packaging. Inspect the precise runtime boundary before changing the defaults.
- `src/app.css`, `uno.config.ts`, `src/lib/theme/`, `src/lib/ux/`, `src/lib/ui/`, and `src/lib/components/` provide the UI system. `m3-motion.ts`, `motion.ts`, and `view-transition.ts` provide interaction foundations. The visual harness is component-level. Read the branding ADRs and use page-level screenshots for full journey changes.
- `src/lib/eval/`, `e2e/`, `docs/testing.md`, and `.github/workflows/` are the verification map. Historical eval gaps include legitimate PT month forms, numbers in words, and verb synonym cases. A passing cassette test does not establish live quality.

For AI engineering work, follow the [approved sequence](./AI_ENGINEERING_PLAN.md). Establish the exact-commit baseline first. Keep reader, mapper, retrieval, and evaluator experiments separate; do not change installed defaults without meeting the documented checks. Keep URL work after the profile and evidence pipeline. The approval in this plan does not authorize unrelated merges, new remote data handling, or publication.

## Slice instructions

### R1 — Establish the baseline and quality rubric

1. Start with existing synthetic fixtures and add only the cases needed to evaluate release behavior. Cover EN and PT-BR, junior and experienced profiles, long histories, ambiguous keywords, absent requirements, facts in two different entries, unsupported dates and metrics, a user edit, and title-only or blocked intake recovered by paste. Use a short set for routine CI and an independently held-out set for selection.
2. Capture the actual user workflow with at least one US Letter pair and one Brazil A4 pair. Collect deterministic and recorded-provider outcomes. Run live evaluation only with explicit owner authorization, compatible credentials, and a clear decision about data sharing. The owner’s real case stays private.
3. Score actual delivered text. Track unsupported claims and factual misbinding, evidence recall and citation precision, required/preferred coverage, false rejections and omissions, correct document language, grounded specificity, clean fallback, and editorial usefulness. Label profile evidence and evidence expressed in the document independently.
4. Inspect real artifacts and keep a results record with the commit, fixture version, provider/model, prompt version, language, template, and environment. Compare Manual, taped, and live results separately. Count reproducible failures. Human reviewers score whether the output highlights the right example, reads naturally, and is sendable with at most minor copy edits.
5. Use benign, synthetic indirect-instruction fixtures for all untrusted text boundaries. Verify validation and fallback at the user-visible document, rather than counting whether the model echoed an instruction in its transient response. Keep expected failures named and tied to the behavior they encode.

### R2 — Preserve the layout through the editor

1. Reproduce with `br-estrategico` and `br-formal`: generate both in Manual, export PDF and DOCX, make a small edit, save, reload, and export again. At the audited commit both changed from A4 to US Letter when reserialized HTML lost `data-template-id`; CV density, heading, and layout attributes also disappeared.
2. Resolve layout from persisted document settings and template identity independently of mutable editor HTML. Check compatibility with existing application fields, draft HTML, custom and uploaded templates, default and legacy IDs, and mirrored records. Test loading old documents and preserve their content.
3. Use the same authoritative settings for preview, printable PDF layout, and DOCX. Keep user edits and selected template separate from regenerated defaults. Define how a template switch after generation affects a saved draft. Apply only the behavior specified in this slice.
4. Assert paper boxes from PDF bytes and DOCX XML, before and after the round trip. Verify selectable text, no lost copy, and template-specific details. Keep a US Letter control as well as an A4 example.

### R3 — Make references evident in exported documents

1. Inspect source samples and compare candidates using original synthetic data. Pick one US Letter pair and one Brazilian A4 pair as acceptance references. Extract reusable rules for paper, reading order, alignment, type scale, whitespace, sections, date placement, list indentation, and letter blocks.
2. Implement visual rules in the deterministic renderer. Use the same document semantics in editor preview, print, PDF, and DOCX. Use real alignment and semantic document structures where supported. Avoid whitespace alignment, silent text truncation, viewport-dependent file geometry, and copying sample applicants’ text or metrics.
3. Verify both rendered files and editable behavior at multiple lengths. Test accented text, actual page breaks, heading with next row, text extraction, alignment, URLs, and a long unbreakable token. Accept flow differences in DOCX viewers where hierarchy and content remain equivalent. Document the first-release template scope and manual PDF/Word or LibreOffice checks.

### R4 — Explain and recover from import failure

1. Return distinct typed outcomes for URL transport, useful content recovered, source, extraction and AI assist. Represent full description, pasted recovery, title only, empty, blocked, timeout, and cancelled without conflating them with provider status. Use status labels only when the underlying fetch evidence supports them.
2. Preserve a supplied link when text is pasted. Keep original and recovered job text in the right fields. Provide visible recovery beside the input and carry source status to the desk. Use a user-supplied employer link or pasted description on blocked boards. Keep best-effort public fetch within site and runtime access constraints.
3. Validate useful posting content with deterministic fixtures, including login or generic page chrome, metadata-only pages, long EN/PT text, legitimate short descriptions, and edited JobSpec. Fit needs enough posting evidence. Manual CV and letter can remain available when their existing inputs suffice. Exercise keyboard, focus, and draft restoration.
4. Test with stubbed responses. Preserve the original fetch reason when AI refine succeeds or falls back. Sanitize diagnostics and show users the action they can take.

### R5 — Harden step I/O and grounding

1. Draw each affected step boundary with four columns: trusted app config, untrusted inputs, typed result, and permitted state transition. Reuse Valibot, prompt modules, and the relevant existing evidence types. Give each contract bounded values, accepted outcomes, versioned adapters where needed, and tests for unexpected shape and size.
2. Keep posting vocabulary, profile facts, approved company facts, editorial template guidance, and derived text as distinct inputs. Add reusable evidence references scoped to a profile entry, a job span, or an approved fact. A useful reference identifies source, item or field, and a plausible stored span. Validate model-returned references against those sources. Treat derived briefing, extracted terms, and prior prose as derived data.
3. Profile normalization proposes individual evidence-backed changes, preserving dates, employer and role relations, user edits, parser records, and conflicts for review. Job requirements cite posting evidence and preserve edited terms. Company extraction records source and approval, and company briefing can reference approved facts in that namespace.
4. For CV and letter, create a small evidence-backed plan before prose where the baseline shows value. Validate the draft by meaningful text unit. Verify the claimed employer, role, date, metric, unit, and relevant relationship. Check for unsupported skills, degrees, accomplishments, and false attributions. Preserve a faithful deterministic segment on failure. Add language and formatting checks without falsely rejecting faithful paraphrases.
5. Treat content from imported files, URL results, retrieved excerpts, draft text, and provider responses as data. Control instructions in the application. Keep model results from choosing tools, endpoints, file paths, or executable actions. Only use provider routes whose completion capabilities and isolation satisfy the approved trust model. Human review is the last checkpoint after runtime validation.
6. Use bounded native structured output where supported, alongside runtime validation. Give one layer ownership of repair and the task deadline. Recheck repaired data through the same contract. Route malformed, unsupported, timed-out and cancelled results through clear outcomes. Never render model HTML or execute model-supplied commands.

### R6 — Make revision a proposal

1. Start with clarify and shorten for one selected block. Capture a stable editor position or block ID, draft revision, exact source text, target language, and template identity before dispatch. Keep intent under app control. Send only necessary neighboring text and evidence.
2. Require a bounded plain-text response or a typed no-change outcome. Check scope, language, relative length, factual equivalence, and any citations. Recheck the target and its revision when applying. A moved selection, another document, cancellation, or intervening edit must never redirect a proposal.
3. Show a diff with accept and dismiss. Apply one undoable TipTap transaction preserving adjacent content and marks. Keep keyboard focus and accessible status. Test moving focus, editing meantime, invalid response, accepting, dismissing, undo, and repeated requests.
4. Keep personal source text out of logs and retain only what the product needs. Handle unsupported or incapable provider configurations with clear copy and a usable manual editor.

### R7 — Review and fix one trust boundary at a time

1. Establish the supported desktop, local browser, and any remote deployment threat models. Inspect current route authorization and local service ownership with controlled synthetic tests. Record which surfaces are enabled in each mode.
2. Separate safe URL/file intake, OS credential behavior, desktop process capabilities, optional storage ownership, and runtime download/installer integrity into distinct PRs. Prioritize public exposure and sensitive data. Use runtime-appropriate request and response limits, validation, bounded paths and destinations, secure credential storage, and explicit provider egress. Review dependencies and packaging signatures against the target platforms.
3. Verify least privilege and clean lifecycle outcomes. Confirm local data and derived indexes can be deleted, credentials migrate without data loss or durable plaintext duplication, and diagnostics avoid raw prompts or personal data. A private report precedes any public issue with sensitive details.
4. Obtain owner approval to merge each security update. Keep the maintainer informed about unresolved release risk without putting reproduction details in open PR descriptions.

### R8 — Improve writing and show coverage honestly

1. Start with content failures from R1. Keep the fit map deterministic and profile-based. Use a shared evidence model for the supported cases while preserving each view’s semantics.
2. Favor the strongest relevant verified accomplishment per requirement. Ensure the CV is scan-friendly and the letter makes a distinct opening, proof, and close with a clear voice. Avoid generic repetition even when facts are scarce. Leave an explicit gap where support is missing.
3. Distinguish profile evidence, evidence referenced in the document, and unsupported or partial requirements. When citations exist, point to the exact draft and profile span. Offer a correction in the profile and a review path for manually authored text.
4. Check final prose, review usefulness, and exported text in both languages. Ask the owner to judge real sendability separately from the synthetic release gate.

### R9 — Measure and, where warranted, add retrieval

1. Establish repeatable cold and warm latency, provider call counts, prompt size, fallback and retry rates, and time to first useful action. Instrument per-stage timing, status, and cancellation with redacted local diagnostics. Reuse `generation-trace.ts` and existing result envelopes where practical.
2. Compare current context, ranked lexical evidence, and hybrid retrieval on the same fixtures, language, and provider. Use existing fit/alias/evidence helpers for an initial lexical path. Retrieve stable factual spans with employer, role, date, and section boundaries intact. Check selectors on the held-out set after tuning.
3. If lexical recall misses genuine paraphrases, test local embeddings with a small in-process store first. Preserve deterministic exact lexical matches for critical skills and identifiers. Use vectors for finding candidates, then validate claims against source text. Model and version the representation so deletion and profile edits invalidate relevant data. Remote embeddings and infrastructure are opt-in major decisions.
4. Cache verified deterministic artifacts and briefings keyed to all relevant inputs and model/prompt/schema/template versions. Use one owner-local cache scope and sensible lifetime. Avoid cross-application leaks and stale summaries. Propagate cancellation and time budgets end to end. Parallelize independent work within rate limits after measuring it.
5. Report p50/p95, token or normalized context size, recall at k, evidence used, unsupported claims, false rejections, fallback, and human preference. A retrieval experiment passes only when downstream writing or selection improves without quality or latency regressions the owner has not accepted. Measure large client chunks at their actual route entry points before splitting routes or adding streaming.

### R10 — Prototype a document-led studio

1. Begin with the desk. Show one main paper surface, a concise application header, document switcher, clear save/export controls, and a dismissible evidence inspector. On compact widths, show one pane and an explicit path to context and evidence. Keep keyboard flow direct and test both CV-only and letter-only plus fit-only and both-output cases.
2. Prototype steel-blue tonal roles across the actual workspace, visible hierarchy between surfaces, warm evidence emphasis, and legible light document paper in dark mode. Keep Material 3 interaction primitives, type roles, elevation, focus and state layers, and spacing coherent across onboarding, template selection, and the desk. Reuse the token generator rather than editing generated files. Ship a single palette decision with the ADR/reference changes it requires.
3. Use motion for actual state changes: flow direction, application list to desk, document tab, inspector, highlight, and proposal diff. Reuse existing shared-axis and duration roles. Use CSS transforms and opacity or native View Transitions where appropriate. Keep content, focus, and export accessible with instant fallback and reduced motion. Avoid animation around typing or UI that changes dimensions unexpectedly.
4. Work back from the document outcome on the landing, onboarding, and intake. Show an original rendered sample, an evidence interaction, and an obvious Manual start. Clear the next task on initial load, failed fetch, partial draft, pending review, ready export, and recovery. Keep copy short and translate changes with product conventions.
5. Verify 320, 390, 768, 1024, and 1440 CSS px plus zoom, touch and keyboard, long Portuguese copy, dark and light, screen reader, reduced motion and forced colors. Run a native WebView smoke where the supported platform requires it. Capture representative route states in addition to preserving the component visual harness.

### R11 — Release acceptance

1. Run the reproducible synthetic gate, including real file downloads plus edit/reopen, and record all remaining expected failures. Secure the owner’s acceptance from a real profile and two or three postings on an intended native build. The outputs should be usable with minor editing.
2. Confirm each supported installer on a clean machine. Check first startup and any runtime acquisition, app restart, preserved drafts, provider configuration and failure, Manual operation, URL fallback, edit, export, and data recovery. Verify offline behavior only for the package that promises it. Avoid advertising a platform or signing status that lacks evidence.
3. Record exact versions, supported targets, artifacts, signing limits, known issues, and rollback path. Keep setup, deployment, privacy, and user docs accurate. Use the existing release checklist for owner-controlled tagging, signing, and publishing.

## Verification commands

Run the repository’s documented commands using the pinned Bun and frozen lockfile. Useful starting points:

```sh
bun install --frozen-lockfile
bun run lint
bun run check
bun run test
bunx playwright install chromium
bun run test:component -- --run
bun run build
bun run test:e2e
```

Use focused test paths before full runs. Match the Ubuntu/Chromium recipe for committed snapshots and use clean native environments for release claims. Run live provider and real-profile checks privately with the owner. Summarize any unavailable verification accurately. Keep manual steps and synthetic CI distinct.

### Final response

Use one brief bullet per delivered PR with what changed, the PR state, and the link. Mention owner approval or verification still open when relevant. For a planning task, link the roadmap and this prompt. Avoid claiming shipping readiness based on tests that only exercise the earlier behavior.
