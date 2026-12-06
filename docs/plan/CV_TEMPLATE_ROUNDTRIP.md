# Base CV round-trip benchmark using Intro's templates

The [incremental reader prototype](./CV_INCREMENTAL_READER.md) was exercised on a deliberately narrow employer/date layout. Before changing uploads, use Intro's own existing styles as a broader, reproducible target. This is an offline source test, not native acceptance or a claim about CVs from other apps.

## Reproduce

```sh
bun x vitest --project release-eval --run src/lib/eval/held-out/cv-template-roundtrip.eval.ts
```

The test uses Intro's actual Manual generator and PDF/DOCX exporters for all six curated CV templates; it doesn't create look-alike files or use third-party sample content. It uses two synthetic profiles from the held-out corpus, with an additional English role and education entry to expose ownership errors. The Brazilian CV yields two PDF pages. Each role has a unique employer and distinct accomplishments. The customizable blank template, LinkedIn, OCR, saved edits, and provider-assisted behavior are outside this test.

The same bytes go through the existing Base CV upload handler (assistance off) and through the unshipped structure reader plus its narrow role mapper. The test checks that employer names, date ranges and accomplishments are present in the exports before scoring import. It reports titles missing at export separately, checks exact dates and whitespace-normalized accomplishment text on the right role, and distinguishes missing matches, unexpected roles, cross-role assignments, and a reader declining to map. It verifies no wrong associations from the prototype but does not require it to claim unsupported layouts. Only fixture IDs, scores, and timings are printed.

## Results on the PR #234 baseline

PDF / DOCX respectively. Counts are out of the expected value **per file**. A successful upload response alone does not imply correct mapping.

| Intro template        | Legacy employers | Legacy exact date ranges | Legacy exact accomplishments on the right role |
| --------------------- | ---------------- | ------------------------ | ---------------------------------------------- |
| Harvard College       | 2/2 · 2/2        | 2/2 · 2/2                | 3/3 · 3/3                                      |
| Stanford Career       | 2/2 · 2/2        | 2/2 · 2/2                | 3/3 · 3/3                                      |
| Oxford Traditional    | 2/2 · 2/2        | 2/2 · 2/2                | 2/3 · 2/3                                      |
| Europass-inspired     | 2/2 · 2/2        | 2/2 · 2/2                | 3/3 · 1/3                                      |
| Currículo Estratégico | 0/6 · 0/6        | 0/6 · 0/6                | 0/22 · 0/22                                    |
| Yale OCS              | 2/2 · 2/2        | 2/2 · 2/2                | 3/3 · 3/3                                      |

- **Brazilian import:** all six role titles, employers, date ranges, and 22 accomplishments are in both exported files. The existing importer returns success but misses all six employer/role associations and returns one unexpected experience entry per file.
- **Europass-inspired export and import:** both job titles are absent from each exported file, so no parser can restore them from the file alone. The legacy importer nevertheless populates incorrect titles (one in PDF, two in DOCX) and adds one unexpected experience entry per file. Fix the export omission separately from the import mapping.
- **Prototype:** the fast reader found text on every PDF page, but its narrow mapper abstained on all 12 artifacts. It therefore cannot replace the existing mapper. There was no OCR recovery to test on these files; the problem occurs after text extraction.
- **Timing:** the benchmark logs the first timed call per file and the median of five repeats, not cold app startup. The handler includes multipart parsing and response serialization, whereas the prototype only reads and maps roles. These figures are useful for detecting unexpectedly expensive cases, not for claiming an end-to-end speedup.

**Next gate:** Use these same exports to improve the local mapper's role and section boundaries, starting with the Brazilian company/title/date sequence, then recheck right-aligned dates and wrapped or dropped accomplishments. Preserve currently passing layouts and abstain on ambiguity instead of reading a title from surrounding text. Keep the separate scan and external-layout cases: Intro's own exports don't represent everything users import.

## Follow-up: stacked Brazilian role blocks

Base CV upload now reuses the local position/list reader when flattened text shows at least two standalone date ranges inside a Portuguese experience section. It replaces only the experience entries, and only if the entire section has repeated, unambiguous employer, title, date range, and bullet blocks. Other uploads keep their existing path. Ambiguous blocks, unsupported layouts, and read limits leave the first-pass result intact. The same narrow fix applies before optional AI cleanup and adds no remote processing.

The six-role fixture now recovers all six employer/title/date associations and the complete accomplishment text under each role in both PDF and DOCX. The PDF uses two pages and includes hanging-indent continuations. Some authored bullets were already combined during export, so exact individual bullet recovery is still not possible in this fixture: the mapper keeps the exported list boundaries and does not guess missing ones. This change does not fix the Europass export or replace the general-purpose mapper. The same 12-file benchmark still reports those limitations.

## Follow-up: Europass-inspired job titles

The experience layout now prints a distinct job title directly below the employer and date line in the draft and both file formats. If the title already stands in for a missing employer, it is not repeated. The round-trip benchmark requires source titles to survive every curated export, and the browser export test checks the title’s position in the edited and reopened Europass-inspired CV. This corrects an omission at generation, not a change to import rules or existing saved drafts.

## Follow-up: keep authored accomplishments separate

Generation now cleans whitespace within each structured profile bullet without merging neighboring entries. Soft-wrap handling remains at the points where plain source lines are parsed. The Brazilian fixture verifies 22 separate draft list items and all 22 distinct accomplishments under the correct six roles after PDF and DOCX round trips. Manual tailoring may still rank relevant bullets first. This does not split accomplishments that were already combined in a saved profile or draft.

## Follow-up: enforce import ownership for all curated layouts

A fresh run at `8be18ca128c9ea11248372bcaff498e4deeaaefc` recovered all employers, job titles, and date ranges in all 12 files. Oxford and Europass still reimported only two of three exact accomplishments in both formats. Oxford appended its skills heading to an accomplishment. Europass also misread a dated education line as work experience and created one extra role in each format. Harvard, Stanford, Yale, and Currículo Estratégico already retained all tested role fields.

Exact aliases for the shipped education, language, skills, and leadership headings now keep those sections out of work history. Education, language, and skills aliases also feed their existing profile sections. Leadership acts as a boundary; this change does not introduce a separate leadership import. All 12 artifacts now pass exact assertions for the fixture identity, each role's employer, title, and dates, and the list of accomplishments belonging to each role. The CI unit job runs this offline check on PRs and pushes, without running optional OCR or requiring an AI provider.
