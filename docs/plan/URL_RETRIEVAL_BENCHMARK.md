# Public URL retrieval qualification

December 22, 2026. This is a small acquisition/mapping diagnostic, not a survey of hiring sites or a claim that the postings remain open. It uses public job detail links, no candidate data, sign-in, private sessions, paid reader, or anti-access workaround. The user's supplied John Deere URL is a known regression case. LinkedIn was not automatically scraped; paste and LinkedIn profile PDF recovery remain available.

## Actual HTTP reader and bounded browser

The opt-in [live benchmark](../../src/lib/eval/held-out/job-url-live.eval.ts) exercises the existing HTTP reader and derives the current JobSpec. Each source is checked against its posted title, a short source-text marker and the recognized detail URL identity; merely reading a page is not counted as a successful extraction. A marker's presence is not a guarantee of complete requirements classification.

| Public detail source                                                                                                                                    | HTTP outcome                                        | Mapping finding                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Greenhouse / DV Trading](https://job-boards.greenhouse.io/dvtrading/jobs/4742955005)                                                                   | 1.72 s; readable                                    | Correct ID; decorated page title instead of role title. Extractor returned 15 required items for a posting with six marked requirements; one required-text marker was retained, but requirement boundaries over-split. |
| [Lever / INFINIT](https://jobs.lever.co/infinit/87b3ab76-0efd-4b4c-a00e-f9e39981999e)                                                                   | 2.47 s; no usable description according to the gate | Exact URL ID and job-specific text present, but the generic reader did not qualify the description.                                                                                                                    |
| [Ashby / Preql](https://jobs.ashbyhq.com/preql/8332eace-9495-481e-af90-885aff97c194/)                                                                   | 1.69 s; readable                                    | Exact title and ID; chosen enterprise-software phrase present in source, not in extracted must-have rows. Classification still needs evaluation.                                                                       |
| [Workday / HP](https://hp.wd5.myworkdayjobs.com/en-US/externalcareersite/job/Porto-Alegre-Rio-Grande-do-Sul-Brazil/Software-Systems-Engineer_UNI4917-2) | 3.37 s; empty text                                  | No verified description; paste recovery.                                                                                                                                                                               |
| [John Deere](https://careers.deere.com/careers/job/137484056447)                                                                                        | 2.45 s; readable                                    | Exact title and requested ID; source's Advanced English requirement retained in must-have. Full claim/qualification coverage and current availability are not established.                                             |

The bounded anonymous browser attempted the two public HTTP misses (Lever and Workday), with only same-origin GET traffic and a capped request count. Both failed with `ERR_EMPTY_RESPONSE` in this environment. This is not proof that a normal user browser cannot read the sites. No browser worker is selected for product integration. The opt-in synthetic browser test continues to compare both paths with known reference requirements.

## Concrete identity and ambiguity correction

The previous conflicting-JSON-LD behavior discarded the structured data, then fell back to unrestricted visible or inline text. A fabricated two-job listing therefore looked like one valid description. The expanded synthetic comparison reproduces this: the browser's combined visible text includes the second role and its Ruby requirement. The HTTP reader now rejects that page as `ambiguous_posting`; providing the original description restores the exact two expected requirements. The earlier single-visible-posting conflict control remains recoverable when exactly one main heading matches one structured candidate and no second title is present. There is no guessing among indistinguishable candidates.

Known Greenhouse, Lever, Ashby, Workday, Deere and LinkedIn detail URLs now have stable posting identifiers. Compare the final URL to the requested detail; an unrelated listing, login redirect or different ID cannot feed Fit. Tracking parameters and genuine equivalent route aliases do not change identity. An explicit known posting URL in JSON-LD can disambiguate; conflicting unbound metadata requires a clearly matching single visible posting or manual recovery. Unknown board URLs remain best effort, not identity-verified. Wrong identity and ambiguity surface distinct EN/PT-BR errors that persist with paste recovery; no AI call receives a rejected description.

This correction concerns vacancy identity, not a full URL transport or outbound-network security review. A redirect is checked before using its returned text. Do not imply this alone qualifies the first-release security gate.

## Next evidence-backed reader choice

Existing HTTP acquisition correctly read the Deere posting and parts of two other boards; the repeatable identity guard addresses the false-success risk before adding new readers. The public, documented exact-detail APIs for [Greenhouse](https://docs.greenhouse.io/job-board.html#retrieve-a-job) and [Lever](https://github.com/lever/postings-api#get-a-specific-job-posting) are a promising next improvement without a browser. A diagnostic GET of each confirmed matching ID/title/hosted URL: Greenhouse 200 with 7,193 bytes at 1.72 s; Lever 200 with 13,288 bytes at 2.21 s and a dedicated qualification list. This is not yet an Intro adapter or classified-requirement pass. Implement bounded, validated single-vacancy adapters only after comparing their content against the same source requirements; never substitute a board-wide search, a form submission or a private API. Continue to mark unavailable/mismatched sources and preserve paste.

Reproduce the read-only public comparison (disabled in ordinary CI):

```sh
INTRO_JOB_URL_LIVE=1 bunx vitest --project release-eval --run src/lib/eval/held-out/job-url-live.eval.ts
INTRO_JOB_URL_BROWSER=1 bunx vitest --project release-eval --run src/lib/eval/held-out/job-url-live.eval.ts
# Synthetic fixtures and Chromium comparison:
bunx vitest --project document-perf --run src/lib/eval/held-out/job-url.perf.ts
```
