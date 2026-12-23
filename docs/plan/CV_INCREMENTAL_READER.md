# Incremental Base CV reader prototype

This follow-on to the [Docling reader spike](./DOCLING_READER_SPIKE.md) compares three lanes: today's text reader and mapper, Intro's readers with layout preserved, and the same layout reader plus Docling on a selected page. It is a local experiment on synthetic files. The original experiment did not change the upload route, storage format, native package, parser default, or LinkedIn behavior. The bounded production adoption below extends the existing native upload flow, not OCR.

## What the candidate keeps

- PDF: page, line, horizontal position and baseline, from the existing unpdf text items. Large gaps and unrelated baselines don't get joined. Line references are scoped to one read, not stable profile IDs.
- DOCX: headings, list paragraphs and container boundaries from the existing Mammoth document transform. The prototype uses the paragraph structure directly, without storing or displaying converted HTML.
- Base CV roles: for an explicit employer/date header followed by a nearby title, keep employer, dates, title and list items with their input line references. The prototype abstains on unsupported layouts rather than borrowing a title from another lane or page. This is a narrow mapper, not a general reading-order fix or a replacement for Profile Review.
- Recovery: on a mixed PDF, copy only the selected empty-native-text page into the Docling fixture. Return OCR blocks as review candidates with their original page number, leaving all first-pass roles unchanged. A page with candidate text is no longer missing text; it does not mean every fact was verified. This prototype doesn't detect substantive gaps on pages that already contain text or auto-merge OCR into a role.

## Reproduce

```sh
bun x vitest --project release-eval --run src/lib/eval/held-out/cv-layout.eval.ts
```

The fast lane and recovery rules run without Python. To include actual OCR, prepare the same Python, model, and Tesseract setup as the [reader spike](./DOCLING_READER_SPIKE.md#run-the-comparison) and set both `INTRO_DOCLING_PYTHON` and `INTRO_DOCLING_ARTIFACTS`. No app installer or production dependency is implied. Record cold and warm native measurements separately before considering a rollout.

## Results

With identical synthetic inputs, the prototype recovered both roles with the expected employers, date ranges, and accomplishments in the single-column PDF, two-column PDF, and DOCX. The current mapper missed those labeled associations on the three fixtures. The prototype retained real DOCX list markers and refused to take a role title from a distant PDF column or a coarse OCR block.

Warm read-plus-map medians (three samples, Linux x64/Node 24.22.3, no OCR): 6.00 → 5.27 ms for the single-column PDF, 4.03 → 3.97 ms for the two-column PDF, and 8.27 → 8.07 ms for DOCX. These are the same content in three formats/layouts, not three independent profiles. The prototype maps only roles, while the baseline maps the full profile, so this is a scale check rather than a speedup claim or a native performance budget.

The mixed-document fixture has a readable CV as page 1 and a raster-only page 2. The fast read selects page 2 only; targeted OCR recovers its text and boxes as review candidates on the original page. The two roles mapped from page 1 remain unchanged. The result does not establish OCR role accuracy or native availability.

**Remaining gate:** Broaden the labeled cases to different role header orders, multiple pages and genuinely interleaved columns. Keep unsupported layouts on the original review path. Test packaging and recovery independently before enabling Docling in an installed app.

The [built-in template round-trip benchmark](./CV_TEMPLATE_ROUNDTRIP.md) now covers six curated PDF and DOCX layouts. The prototype abstains on those files; the existing round-trip regressions protect those mappings.

### Mixed-page regression

The EN and PT-BR synthetic fixtures each include a native role, a selectable header above a scanned role, and two negative controls: a small logo-sized raster and a large image alongside readable text. The current blank-page rule still finds no recovery candidate in either mixed file; it does select the raster-only positive controls. The test explicitly selects original page 2 to measure recovery independently of routing. It rejects proposals from the decorative pages and maps Docling's one-page slice back to the original page. Native lines and the original role stay unchanged; recovered blocks are review-only.

Run the provider-free controls with `bun run test -- src/lib/eval/held-out/cv-mixed-page.test.ts`. With the pinned offline [Docling setup](./DOCLING_READER_SPIKE.md#run-the-comparison), run `bun x vitest --project release-eval --run src/lib/eval/held-out/cv-mixed-page.eval.ts`. The report separates matching words, phrase order, and an exact passage inside one anchored block. In the measured English case, all achievement words were found, but one was in a detached block and the phrase was not intact. The Portuguese phrase survived intact. Neither is an automatic role-ownership decision. The fixtures do not validate a routing threshold or justify changing the current reader default.

### Page-selection comparison

Run `python scripts/eval/cv-ocr-routing.py` in a separate Python environment with PyMuPDF 1.26.6. It creates ten fictional PDF pages in memory and measures selectable lines and placed image rectangles. The blank-text rule is a baseline computed on the same PyMuPDF signals as the two candidates, not a second run of Intro's production importer.

| Rule                                  | Scan pages caught (of 5) | Unnecessary OCR requests (of 5 controls) |
| ------------------------------------- | -----------------------: | ---------------------------------------: |
| Blank text only                       |                        1 |                                        0 |
| Large image and at most one text line |                        2 |                                        1 |
| Large image without overlapping text  |                        4 |                                        2 |

The last rule misses a small scanned certification. Two scan/decorative pairs have identical text counts and image geometry, so these signals alone cannot identify what the raster contains. This is a synthetic comparison, not a threshold calibration, OCR-quality measurement, or installed latency result. Keep the current default. Next compare a bounded image-content check with explicit page selection on independent examples, and keep any recovered evidence review-only.

### Bounded image-content check

Run the opt-in benchmark with PyMuPDF 1.26.6, Tesseract 5.5.0, and
`eng` and `por` from the [tessdata_fast 4.1.0 release](https://github.com/tesseract-ocr/tessdata_fast/tree/4.1.0):

```sh
OMP_THREAD_LIMIT=1 python scripts/eval/cv-ocr-content.py
```

Use `TESSDATA_PREFIX` if the language files are outside the default directory.
The benchmark creates eight fictional pages; no user data, app runtime, or cloud models are used.
The probe tries one image region per page, up to 350,000 square PDF points, at 144 dpi with a five-second OCR subprocess timeout.
A detected line needs at least two tokens. Lines already present in the selectable text are removed using normalized exact matching.
The explicit-selection arm uses 216 dpi over the whole page and receives the correct page from fixture labels, not from an observed user selection.
The blank-text control uses the same full-page recovery but only when there is no selectable text.

| Approach              | Missing passages recovered (of 4) | Unnecessary review requests (of 4 controls) |
| --------------------- | --------------------------------: | ------------------------------------------: |
| Blank-text rule       |                                 1 |                                           0 |
| Bounded image probe   |                                 3 |                                           1 |
| Correct page supplied |                                 4 |                                Not measured |

The probe recovered the small Portuguese certification and the missing English achievement; it correctly withheld a duplicate text layer.
It also proposed a readable Portuguese decorative badge at exactly the certification's placement and size. It skipped an oversized scan rather than treating it as clean, and whole-page OCR recovered that passage when the page was supplied.
Matched text means normalized exact word sequence, not confidence in field or role ownership. No recovered material is written or accepted.
The results were stable over three local runs: crop/render plus probe took 79–178 ms per attempted region, and full-page OCR took 161–237 ms per attempted page. These are synthetic Linux timings, not desktop performance guarantees.

Leave the default unchanged. Use explicit page selection as a recovery control in the next holdout, not as evidence of usability.
A content probe may nominate a page for review, but finding new text is not enough to infer useful CV evidence.

### Recovery ownership holdout

Two new fictional CVs (EN and PT-BR) each have two roles at one employer on original page 2, with selectable titles, dates and one bullet per role. A separate sidebar provides a column boundary. The deterministic test supplies proposed OCR blocks and checks their page/geometry against the fixture’s known role regions. Reordering the roles preserves ownership. Swapping the two recovered passages still matches both texts, but credits neither recovered bullet to its original role and records two wrong owners. Wrong-page, unanchored and gutter-crossing proposals resolve to no role. Native evidence stays unchanged in every case.

```sh
bun run test -- src/lib/eval/held-out/cv-recovery-ownership.test.ts
```

For an actual local OCR check, use Poppler `pdftoppm`, Tesseract and the same English and Portuguese language files as the bounded probe above:

```sh
INTRO_TESSERACT_OWNERSHIP=1 OMP_THREAD_LIMIT=1 bun x vitest --project release-eval --run src/lib/eval/held-out/cv-recovery-ownership.eval.ts
```

The opt-in check renders four short strips at 216 dpi, embeds their pixels where the missing bullets belong, and recognizes the supplied strips with Tesseract. On Linux (Poppler 26.05.0, Tesseract 5.5.0, tessdata_fast 4.1.0), it recovered all four passages with boxes in the correct role regions. The harness replays the blocks through Intro’s existing review-only envelope. This measures recovery and the ownership check on known positioned crops, not page discovery, Docling inference, user review or a general ownership algorithm. No recovered bullet enters the mapped roles. Keep production import and routing unchanged.

### Bounded production adoption

Base CV upload now shortlists repeated employer-pipe-date rows in an explicit Experience section. The second native read is limited to a complete one-page PDF or DOCX body with matching flattened lines, unique source anchors, role-title cues, a valid date range and at least one explicit bullet per role. It does not replace a complete plausible legacy mapping, discard a project, or cross pages, table cells, columns, missing text or unrecognized continuations. Otherwise retain the original mapping and Profile Review. No additional provider calls or dependencies are introduced. The CV structurer also recognizes unique consecutive labeled credential issuer/date metadata; ambiguous metadata remains text for review.

The actual upload test requires all eight labeled employer, date, accomplishment, ownership and certification checks for the same synthetic single-/two-column PDF and DOCX. The separate LinkedIn export remains a control. This establishes a narrow correction, not general CV parsing reliability or installed-app performance.

Local Linux x64 warm diagnostic (six samples after one warm-up, same synthetic inputs): flat extract+map versus actual multipart handler with the optional second read was 3.84 → 7.83 ms (single-column PDF), 2.08 → 5.88 ms (two-column PDF), and 5.81 → 14.47 ms (DOCX). The handler includes request parsing and serialization, so these are not isolated reader overhead or installed latency guarantees. Other layouts do not trigger the extra read.

### Dated-role document provenance

For the bounded complete dated-employer layout (single-page PDF or DOCX body), the import retains versioned reader line references for company/date, title and each list item. The source revision is a SHA-256 fingerprint of the exact uploaded bytes; a second fingerprint binds the original role ID, exact owned fields and ordered bullets to those references. No second source-text copy, local path or embedded document is stored. Correct legacy mappings retain anchors only on exact one-to-one field agreement. Ambiguous and unsupported layouts continue to use existing profile evidence without a claimed source line.

Retrieval and the current Fit approval snapshot carry a valid reference only for the matching unchanged role field. An edit to any owned value, reassigned/duplicate role ID, invalid anchor or duplicate bullet suppresses the corresponding document attribution; it does not remove the user's reviewed profile text. Reordering intact roles and re-importing an existing role preserve the original reference. These references identify the reader's output for that file revision; they do not prove the source's factual truth and never add candidate evidence. Provider context and document exports omit the document-origin metadata. This slice does not certify page-level attribution for arbitrary CV/LinkedIn/OCR layouts.
