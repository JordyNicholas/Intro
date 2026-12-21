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
