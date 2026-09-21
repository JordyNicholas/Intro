# Jordy Nicholas — cover letter

A one-page cover letter for Jordy Nicholas Campos da Silva, in English and Portuguese. This is the usual format: a single A4 page you attach as a PDF next to the CV, or paste into an application form. It is not a website you send to anyone.

The files you send are in `letters/`:

- `letters/Jordy_Nicholas_Cover_Letter_EN.pdf`
- `letters/Jordy_Nicholas_Cover_Letter_PT.pdf`

Plain-text copies sit beside them, for forms that ask you to paste the letter.

The PDFs are a master version. They read cleanly with no company filled in. Before you send one, put the company and the job title in the letter. One sentence about that company, in your own words, belongs there too.

## Tailor it, then export again

The page at [http://127.0.0.1:4317](http://127.0.0.1:4317) is only a desk for editing. It does not replace the PDF.

```bash
npm install
npm run dev
```

1. Choose **English** or **Português**.
2. Add the company and job title.
3. Pick an emphasis:
   - **Balanced** leads with the AWS record, then the path from Cruzeiro.
   - **Platform** stays on Aurora, Step Functions, access control, and release artifacts.
   - **Trajectory** leads with the plant, then the engineering.
4. The shop-floor years (production, wheel painting, and first place in the 2023 Maxion Team Awards) are on LinkedIn, not in the short CV. Turn that switch off if the CV you attach leaves them out.
5. Use **Print or PDF**, A4, and save the file. That PDF is the cover letter.

To rebuild the master PDFs in `letters/`:

```bash
node --experimental-strip-types scripts/export-letters.ts
```

## What it will not invent

Figures in the letter are the ones already on the CV: the PostgreSQL 15.12 → 17.7 upgrade, the 10,000 Step Functions executions, the encrypted export pipeline, the Lambda authorizer. The 2023 team award is the one named on LinkedIn. The sentence about why a specific company is yours to write.
