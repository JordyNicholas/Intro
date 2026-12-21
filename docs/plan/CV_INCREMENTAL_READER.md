# Incremental Base CV reader prototype

This follow-on to the [Docling reader spike](./DOCLING_READER_SPIKE.md) compares three lanes: today's text reader and mapper, Intro's readers with layout preserved, and the same layout reader plus Docling on a selected page. It is a local experiment on synthetic files. No upload route, storage format, native package, parser default, or LinkedIn behavior changes.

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

**Next gate:** Broaden the labeled cases to different role header orders, multiple pages and genuine interleaved columns. Compare false associations, abstentions and supported role recall before wiring the candidate into Base CV upload. Then test packaging and recovery independently before enabling Docling in an installed app.

The [built-in template round-trip benchmark](./CV_TEMPLATE_ROUNDTRIP.md) now covers six curated PDF and DOCX layouts. The prototype abstains on those files; expand role mapping and measure again before wiring it into uploads.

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
