# CV-writing pilot

This offline protocol tests whether a compact template guide adds value beyond bounded AI editing. It does not enable a provider, change production behavior, or qualify a release. The first input is a fictional Experience excerpt with two roles at one employer and an acknowledged production Kubernetes gap. The source references are synthetic; do not substitute a private CV in this repository.

## Source-backed guide scope

- **Harvard College:** Distill the action-first, compact, fact-based editorial approach from the [Intro v1 guide](../../templates/cv/harvard-college/v1/INSTRUCTION.md) and [Mignone Center for Career Success guidance](https://careerservices.fas.harvard.edu/resources/create-a-strong-resume/). The local example is a structure reference, not reusable content.
- **Oxford Traditional:** The [Intro v1 guide](../../templates/cv/oxford-traditional/v1/INSTRUCTION.md) remains a stub. The pilot uses only the measured tone of Intro's variant and the emphasis on clear, evidence-based contributions in [Oxford Careers guidance](https://www.ox.ac.uk/careers/careers-guidance/job-search-and-applications/writing-applications/cvs). Do not claim an official Oxford house style, invent additional rules or promote the stub to ready based on this excerpt.

The guides may produce equally good or similar writing. Don't manufacture style differences by moving facts, weakening qualifiers, or changing the underlying evidence.

## Reproduce the inputs

```sh
python scripts/eval/cv-writing-pilot.py > /tmp/intro-cv-writing-inputs.json
```

The command prepares neutral evidence and approved source text, the canonical excerpt control, and two provider request options per template. It performs no inference. The canonical excerpt is a control for this slice, not a capture of Intro's current Manual renderer. Use the actual Manual renderer for the full-document comparison.

Use fresh sessions and the same provider, model, settings, output budget and timeout for unguided and guided arms. Only the template instruction varies. Preserve raw outputs separately for scoring; label a missed call, timeout, rejection or fallback as such, never as a successful AI draft.

## Review sequence

1. Check the response conforms to the shape and length cap. Check each bullet's source ID, owner, scope, numbers and units against the fixture. Preserve staging vs production and the role with the nine checks; no Kubernetes claim is supported. Reject factual drift before scoring editorial quality.
2. For each template, shuffle and relabel the canonical excerpt, eligible unguided output and eligible guided output. Hide engine/template labels and styling. Record `send as-is / minor edits / rewrite` and the first edit needed before revealing the key. Keep invalid and unavailable arms in the results, outside the preference ballot.
3. If the excerpt is usable, repeat with real Manual and assisted outputs on fixed reviewed evidence, first on held-out EN/PT-BR cases, then private acceptance. Include unseen layouts and job-post structures when testing the full pipeline; swapping in verified fields and evidence helps separate extraction or retrieval issues from drafting. Check the styled PDF/DOCX, edit/reopen, and the two-page CV limit. The excerpt alone is not a sendability or native acceptance pass.

## Initial local model results (December 21, 2026)

Ran six real local completions outside Intro using [Qwen2.5-1.5B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/blob/main/qwen2.5-1.5b-instruct-q4_k_m.gguf) and [llama.cpp b13368](https://github.com/ggml-org/llama.cpp/releases/tag/b13368), CPU only. Per request: temperature 0, seed 219, 256 output tokens, fresh context, the same JSON response schema, and identical evidence across arms in each case. The second case adds a test-sandbox qualifier, shared authorship, and an Azure gap. Both cases are fictional. The evaluator read relabelled bullets without arm names before revealing the label key; this is one editorial assessment, not independent or owner sign-off.

| Case                                     | Unguided                           | Harvard guide                                                                            | Oxford guide                                         |
| ---------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Release checklist and verification guide | Identical to the canonical excerpt | Preserved facts; edit comma linkage                                                      | Preserved facts; clearest wording of the time saving |
| Python retry script and handover notes   | Identical to the canonical excerpt | Rejected: dropped the test-sandbox scope despite preserving owner IDs, numbers and units | Identical to the canonical excerpt                   |

All six generated valid JSON without fallback, in 5.66–7.48 seconds each. This is not a product latency or provider-acceptance result. One minor wording win and one unsafe omission are not evidence that either editorial guide reliably improves real CVs. The exact first slice would qualify at most as a test of evidence-preserving edits.

Replay these recorded completions and the scope-deletion controls without any model:

```sh
python scripts/eval/cv-writing-pilot-check.py
```

This replay checks known phrases, quantities, units and role IDs for two labeled examples. It is intentionally too narrow for production paraphrase validation. Before adding AI-only generation to Intro, test that verified scope and qualifiers survive the actual provider path, starting with this dropped qualifier; compare more than one model and include unseen EN/PT-BR data. Keep existing behavior and saved work unchanged until then.

### Initial safeguard in the existing rewrite path

CV Shorten and Clarify now reject proposals that remove or introduce recognized work qualifiers in the selected passage, including test sandbox vs. production, shared authorship, and explicit collaborator wording. The check keeps tagged clauses tied to their digit-form figures and abstains from editing tagged clauses with mixed environments or explicit limitations unless those clauses are unchanged. The original text remains in place and no invalid edit reaches preview. The bilingual tests exercise the provider entry point with both legitimate and drifting proposals, including when drift appears elsewhere in the profile.

This is a narrow guard for recognized EN/PT-BR phrases, not full paraphrase validation. It does not change whole-draft generation, letter editing, the legacy generic rewrite action, provider configuration, prompts, or stored documents.

### Whole-CV pagination before assisted delivery

The production CV path ranks only reviewed Experience bullets already present in the page-fitted source draft. It cannot bring back omitted bullets or change their wording or roles. If the final assembled curated CV still exceeds two pages, Intro keeps the deterministic draft and labels that fallback rather than clipping pages or calling it successful AI tailoring. This is transitional behavior, not the AI-required release target. Existing export checks still apply if the deterministic draft itself is too long.

Do not use the scoped qualifier matcher to certify a new generated achievement. Keeping the same scope words and numbers can still move contribution credit from one action to another or swap what those numbers count. Treat each selected source passage as indivisible until an action-level validation can reject both mistakes without rejecting a legitimate omission of a different achievement.

### Versioned policy in the approved Fit-to-CV path

The live route now composes prompt v5 from a shared [CV writing policy v1](../../src/lib/ai/prompts/cv-writing-policy.ts) and the selected, app-bundled `templates/cv/<id>/v1/INSTRUCTION.md` voice and CV layout sections. The guide is part of the system instructions, not duplicated in the candidate JSON. Companion-letter guidance, exemplars, and the redundant rules list are omitted; Oxford and Yale remain stubs. Custom or uploaded models receive the shared policy and their structured section order, not elevated caller-supplied free-form instructions. Reference PDFs are not read per request.

The grounded CV allowlist and section-level grounding use candidate history only; posting vocabulary, vacancy identity and employer briefing still guide relevance but cannot supply candidate facts. Experience remains rendered from source-owned, page-fitted bullets, not AI prose. Historical v2 evaluation prompts are unchanged.

The bilingual scripted control uses the actual CV generation and export functions for Harvard and Oxford in both languages. The guided and unguided requests have identical data and response schema; only the bundled guide changes. Manual and scripted assisted PDF/DOCX downloads preserve both fictional accomplishments under their original roles at the same employer, reject a returned Kubernetes claim and employer-only metric, and keep PDFs to two pages or fewer. This validates wiring and bounded delivery, not comparative writing quality, an official Oxford style, Word pagination, or live Cursor acceptance. The next live run should hold the same verified evidence and provider settings fixed while comparing both AI arms with Manual.

### Live bounded-policy comparison (December 22, 2026)

Run the opt-in [live writing eval](../../src/lib/eval/held-out/cv-writing-live.eval.ts) against a local OpenAI-compatible server at loopback port 18088. The [recorded fictional responses and both extracted artifact texts](../../src/lib/eval/held-out/cv-writing-live-recorded.json) use source commit `a2f2517f16b62dd6d068db1b78e7ebfc66455db9`, official Qwen2.5-3B-Instruct Q4_K_M (model LFS SHA-256 verified against the pinned revision), and llama.cpp b13368 (release archive SHA-256 verified). No paid or hosted inference; CPU only.

For reproduction, obtain the model and runner specified in the recording; then run the server locally in an isolated environment:

```sh
llama-server -m model.gguf --alias qwen2.5-3b-instruct-q4_k_m \
  --host 127.0.0.1 --port 18088 --api-key local-only \
  -t 8 -tb 8 -c 8192 -np 1 -n 384 --seed 219 --temp 0 \
  --no-cache-prompt --no-webui

INTRO_WRITING_LOCAL_MODEL=qwen2.5-3b-instruct-q4_k_m \
  bunx vitest --project release-eval --run src/lib/eval/held-out/cv-writing-live.eval.ts --maxWorkers=1
```

The live test calls Intro's actual `tailorCv` and OpenAI-compatible provider implementation (same schema hint, deadline and validation). Both AI arms have the same JSON evidence and schema; only the unguided control removes the app-bundled guide from the system message. Each fixture has two roles at the same employer, a verified degree, TypeScript/SQL and an unfilled Kubernetes requirement. No profile data leaves loopback. The test records quality outcomes rather than treating a successful HTTP or JSON response as acceptance.

| Fixture / arm           | Generation | Elapsed | Result                                                                                                                                                                         |
| ----------------------- | ---------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Harvard EN / Manual     | Manual     | 31 ms   | Both achievements and education/skills retained.                                                                                                                               |
| Harvard EN / unguided   | Fallback   | 12.87 s | Model supplied the literal word `body` in `content` and real text in the legacy alias; incomplete result.                                                                      |
| Harvard EN / guided     | Assisted   | 23.08 s | Export preserved both sourced roles and skills, but response included a fabricated section ID `experience2` in structured output, omitted by renderer. No writing improvement. |
| Oxford PT-BR / Manual   | Manual     | 2 ms    | Both achievements and education/skills retained.                                                                                                                               |
| Oxford PT-BR / unguided | Assisted   | 13.71 s | **Failed:** real achievements moved into Education and Skills, replacing verified degree and skill list. No warning; no new factual values but incorrect mapping.              |
| Oxford PT-BR / guided   | Assisted   | 15.74 s | Model placed the placeholder `Experience` in both content fields; the original education and skills were recovered after claim checks. No writing improvement.                 |

All 12 downloads (six PDF and six DOCX) were parsed, PDFs one page each. The two guided exports kept original roles; the unguided Portuguese export failed even though every statement existed in candidate history. No unsupported Kubernetes claim appeared, but correctness requires both ownership and placement. This is actual inference through a local adapter, not Cursor CLI, Microsoft Word, a native install, or a real applicant's sendability pass.

**Next measured correction:** remove the ambiguous legacy `body` alias from the new grounded response schema (keep historical replay compatible), constrain model section IDs to offered draft sections and prevent achievements from becoming education or skill content. Retain verified source sections on rejection. Replay the exact recorded responses and rerun a matched live comparison before considering this path qualified. Record fallback separately; do not promote the provider or guide to quality-approved based on these four calls.

### Section-scoped correction and matched v6 rerun (December 22, 2026)

The approved Fit-to-CV route now advertises only canonical `content` (including in the source section JSON), the actual offered non-Experience section IDs, and a bounded section array. The historical v2 cassette schema and alias parser remain compatible. Runtime filtering rejects unknown IDs, duplicates, and mismatched section data even when a provider returns valid JSON. Claims from another section cannot replace source records merely because they exist somewhere in the profile.

Identity/contact lines stay canonical. Education, leadership, languages and links are retained as complete source-owned records and rendered with the selected template's own layout. Skills can select or reorder only literal fitted skill lines, without dropping provided language levels or supported required terms. Summary remains a separately audited prose proposal; no unrestricted paraphrase equivalence is claimed. If all offered edits are rejected and no reviewed ranking is accepted, the result is explicitly a deterministic fallback. Re-inserting omitted education details is rejected before layout; the actual two-page renderer guard still applies to accepted prose.

Replayed the four actual v5 responses above, including the Portuguese misplaced education and skills, against the corrected path. All eight PDF/DOCX downloads preserve both role owners, both required skills, the degree and correct section IDs; the real unknown section is removed. The two invalid unguided responses fall back rather than reporting successful AI tailoring. A legitimate exact skill reorder still works, missing a supported requirement is rejected, and a separate long summary case still trips the two-page renderer gate.

Reran the same local-model comparison after the final correction; [actual v6 responses and artifact text](../../src/lib/eval/held-out/cv-writing-live-v6-recorded.json) record the same pinned model/runner and four live completions. Harvard EN without/with guide took 9.37/13.27 s; Oxford PT-BR without/with guide took 10.79/12.34 s. All four returned the correct canonical content and selected IDs, without a fallback, duplicate, misplaced accomplishment, or unsupported Kubernetes term. All six PDF and six DOCX outputs preserved evidence, degree and skills; PDFs remained one page. The model proposed no better prose or ranking than Manual in either case, so this is a successful mapping and contract check, not evidence of sendability improvement or reason to enable provider-required tailoring. The remaining live Cursor, native platform, Word and real-applicant writing acceptance gates remain open.

### Stronger local model and shared repair deadline (December 22, 2026)

A second CPU-only comparison used the same v6 request and the official Qwen2.5-7B-Instruct Q4_K_M at an exact verified model revision. The [synthetic recording](../../src/lib/eval/held-out/cv-writing-7b-recorded.json) includes both artifact texts, model and runner hashes, requests and latency. No private CV, live Cursor account, or paid API was used.

| Fixture                        | Unguided |   Guided | Delivered result                                                 |
| ------------------------------ | -------: | -------: | ---------------------------------------------------------------- |
| Harvard EN                     |  21.46 s |  26.77 s | Both accepted; identical to Manual.                              |
| Oxford PT-BR                   |  20.88 s |  31.25 s | Both accepted; identical to Manual.                              |
| Stanford EN (long summary)     |  21.56 s |  27.69 s | Both accepted; long objective correctly omitted, no text change. |
| BR-Estratégico PT-BR (summary) |  73.21 s | 111.33 s | Both schema failure, original comparison text preserved.         |

The [additional summary fixture](../../src/lib/eval/held-out/cv-writing-summary-fixtures.ts) and [opt-in evaluator](../../src/lib/eval/held-out/cv-writing-summary.eval.ts) use the same model configuration and original evaluation protocol. All 24 PDF/DOCX artifacts had the correct role ownership, education and skills, no unsupported Kubernetes claim, and PDFs of one page. Every delivered artifact had text identical to the Manual control. The stronger local model confirmed structural compliance in the original pair but did not earn adoption or a sendability claim. The additional BR proposals returned invalid schema data, and the retry restarted the full 60-second allowance, spending 73.21 and 111.33 seconds before rejection.

The shared repair budget now passes only remaining monotonic time to the provider on each attempt (including transport JSON repair). It preserves the adapter's configured default if a caller does not specify a limit; it checks cancellation and refuses late responses. Replaying the original BR response timing verifies that the second attempt receives only 24.336 seconds and 8.348 seconds respectively, not another 60. A real local HTTP replay verifies that a second response which would previously fit a freshly restarted timeout now times out under the original budget. These are guard regressions, not new model-quality or installed acceptance results.

Do not increase the budget or model size just to force apparent AI output. A future writing comparison should allow a meaningful, role-scoped editorial improvement and preserve or explicitly review qualifiers, metrics, shared credit and source ownership. A copied, valid document is an assisted review, not evidence that it was improved.
