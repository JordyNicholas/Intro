# MVP acceptance plan — Intro

**Status** — The first-release quality gate is open.

**Companions** — [Roadmap](../ROADMAP.md) · [Implementation prompt](./RELEASE_AGENT_PROMPT.md) · [Testing](../testing.md) · [Release checklist](../reference/release-checklist.md)

## Milestone

A person can complete **profile → job → generate → review → edit → export** and get a useful CV and cover letter for a real application. The release record confirms both the synthetic and real-world gates.

The deterministic fit map landed in [#141](https://github.com/JordyNicholas/Intro/pull/141), and the first CV and letter grounding slice landed in [#143](https://github.com/JordyNicholas/Intro/pull/143). The baseline still has open document quality, layout, and workflow issues. Read the [audit and release slices](../ROADMAP.md#audit-findings) for their status. The [previous MVP plan](https://github.com/JordyNicholas/Intro/blob/4d7c7c162ccffa3974ee5221b192420a27fe8525/docs/plan/MVP_PLAN.md) preserves the original slice details.

The [AI engineering implementation plan](./AI_ENGINEERING_PLAN.md) defines the baseline, parser and retrieval experiments, and rollout order. Those experiments do not replace the gates below. Fit must be resolved before either Manual or assisted Draft; an acknowledged gap is not evidence in a document.

## Automated gate

Use synthetic profiles, postings, layout fixtures, and replayed provider responses. Cover English and Brazilian Portuguese, required and preferred skills, missing evidence, adjacent roles with similar facts, partial or blocked import, invalid model output, and changes to an active draft.

1. **Facts and language.** Zero invented facts, misattributed claims, or wrong-language output in the release set. Supported paraphrases and source-backed numbers survive. Gaps and fallback outcomes are explicit.
2. **Coverage.** Separate the requirements evidenced in the profile from the requirements addressed in the final draft. Verify citations against source text. The evaluator checks what appears in the delivered document.
3. **Output.** Generate both artifacts and download actual PDFs and DOCX files. Check geometry, readable text, expected hierarchy, and template fidelity after editing, saving, and reopening. Include a short and long example in the selected paper sizes.
4. **Trust and workflow.** Confirm import recovery, correct targeting of accepted edit proposals, Manual mode, and compatible loading for existing drafts. Use controlled fixtures for external-access and failure cases.

Track expected failures by behavior. Keep nondeterministic live providers outside routine CI. Record the commit, environment, fixture version, and applicable provider and prompt metadata.

## Real-world gate

**Owner:** Jordy. Start on Windows or Ubuntu using the intended desktop build. Run with a real profile and two or three real postings. Keep the materials and output private.

1. Import and verify profile facts. Target a real job and complete one recovery through paste or an alternate employer link.
2. Generate both documents with an approved live provider. Check whether each document makes strong, accurate use of the candidate’s available evidence and identifies important gaps. Run a Manual case to confirm the fallback path.
3. Edit a small passage, reopen the application, and download both file types. Check spacing, page shape, readability, language, tone, and the actual final text.
4. Decide whether the exported documents are sendable with only small edits. Capture only anonymized takeaways and aggregate results.

## Working agreement

Use one outcome per PR. Pair changes with focused verification and the related English docs. Ordinary verified changes can merge without a separate owner decision. New features, security changes, and other major changes require the owner’s approval to merge. Release tags, signing, and publication are owner-controlled. Report each PR’s link and a short description of its outcome.
