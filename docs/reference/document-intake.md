# Document intake limits

Profile imports (base CV and LinkedIn export) and uploaded CV models share the same bounded file reader. A file is source evidence only; parsing never grants permission to execute instructions or update a reviewed profile.

| Limit             |                                                              Value |
| ----------------- | -----------------------------------------------------------------: |
| File payload      |                                                              8 MiB |
| Multipart request |                                     9 MiB, 15-second read deadline |
| PDF               |                                                           20 pages |
| Emitted text      |                         250,000 characters, 100,000 PDF text items |
| DOCX archive      | 512 parsed entries, 8 MiB per expanded part, 32 MiB total expanded |

Count the body before parsing multipart data, check the actual file size, and enforce content bounds separately. PDF pages are read in sequence, with bounded emitted text and cleanup; the previous merged text normalization and coordinates are retained. DOCX uses the already-pinned JSZip parser shared with Mammoth to count decompressed bytes, then Mammoth reads the verified archive in memory. No archive is extracted to disk. The optional structural read uses the same limits. Reject malformed or oversized inputs with a recoverable status rather than truncating an applicant's evidence or invoking the AI provider on partial content. Profiles and models remain unchanged on import failure.

The browser checks file size ahead of upload and provides localized messages for the application limits or a lower transport limit. The packaged adapter-node listener may still enforce its lower configured request-size limit; increasing that global limit is a separate server policy decision. Binary parser internals are not exposed in import errors.

These caps constrain the supported application paths; they are not a process-isolation or absolute CPU/memory guarantee for malformed compressed documents. Native sandboxing and other service/credential boundaries require separate review.

## Verification

The synthetic regression set checks valid PDF/DOCX intake and page order, rejection of long PDFs and oversized DOCX content, upload size/deadline recovery, and both upload endpoints. The existing template roundtrip and release evals remain the reference for mapping quality. The staged server smoke check now exercises real synthetic PDF and DOCX uploads and the long-PDF recovery path. On the installer-pinned Bun 1.2.23, both owner-provided language variants retained the exact previous extracted text and readable pages; no personal records are included in tests or reports. Test and packaging checks are separate from live-provider and installed desktop acceptance.
