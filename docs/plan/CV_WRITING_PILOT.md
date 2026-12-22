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
