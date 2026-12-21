import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { attachCvRecovery, readCvLayout } from '$lib/profile/cv-layout';
import { mapCvLayoutRoles } from '$lib/profile/cv-layout-roles';
import {
	mixedCvCases,
	mixedCvFixture,
	mixedCvVersion,
	originalRecoveryPage,
	scoreScannedRole
} from './cv-mixed-page-fixtures';
import { doclingAssets, doclingPython, readDoclingFixtures } from './docling-eval-runner';

it.skipIf(!doclingPython && !doclingAssets)(
	'compares forced Docling recovery with native routing for bilingual mixed-page CVs',
	async () => {
		if (!doclingPython || !doclingAssets)
			throw new Error('Set both INTRO_DOCLING_PYTHON and INTRO_DOCLING_ARTIFACTS');
		const scratch = await mkdtemp(join(tmpdir(), 'intro-cv-mixed-page-'));
		try {
			const fixtures = await Promise.all(
				mixedCvCases.map(async (c) => {
					const { original, selected } = await mixedCvFixture(c);
					const path = join(scratch, `${c.lang}-selected.pdf`);
					await writeFile(path, selected);
					return { c, original, path };
				})
			);
			const result = readDoclingFixtures(
				fixtures.map(({ path }) => path),
				true
			);
			for (const { c, original } of fixtures) {
				const row = result.find(({ file }) => file === `${c.lang}-selected.pdf`)!;
				const baseline = await readCvLayout(original, 'pdf');
				expect(baseline.emptyPages).toEqual([]);
				const { candidate, ...score } = scoreScannedRole(c, row.blocks);
				expect(score.fieldProbes).toEqual({ company: true, title: true, dates: true });
				expect(score.recoveredWords).toBe(score.expectedWords);
				expect(attachCvRecovery(baseline, [candidate]).review).toEqual([]);
				const forced = attachCvRecovery({ ...baseline, emptyPages: [originalRecoveryPage] }, [
					candidate
				]);
				expect(forced.review.map(({ page }) => page)).toEqual([originalRecoveryPage]);
				expect(forced.layout.lines).toBe(baseline.lines);
				expect(mapCvLayoutRoles(forced.layout)).toEqual(mapCvLayoutRoles(baseline));

				// Phrase order can vary by OCR version; measure it without using
				// bag-of-words success as either a quote or role-ownership pass.
				process.stdout.write(
					`${JSON.stringify({
						eval: mixedCvVersion,
						lang: c.lang,
						originalPage: originalRecoveryPage,
						nativeRouted: baseline.emptyPages,
						anchoredBlocks: candidate.blocks.length,
						...score,
						reviewOnly: true,
						processFirstMs: row.processFirstMs,
						warmMs: row.warmMs
					})}\n`
				);
			}
		} finally {
			await rm(scratch, { recursive: true, force: true });
		}
	},
	130_000
);
