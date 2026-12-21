import { PDFDocument } from 'pdf-lib';
import { expect, it } from 'vitest';
import { attachCvRecovery, readCvLayout } from '$lib/profile/cv-layout';
import { mapCvLayoutRoles } from '$lib/profile/cv-layout-roles';
import {
	decorativePages,
	mixedCvCases,
	mixedCvFixture,
	originalRecoveryPage,
	scoreScannedRole
} from './cv-mixed-page-fixtures';
import type { DoclingBlock } from './docling-eval-runner';

const anchoredBlock = (id: string, text: string, page = 1): DoclingBlock => ({
	id,
	text,
	kind: 'text',
	level: 0,
	parentId: null,
	anchors: [{ page, box: { l: 40, b: 570, r: 500, t: 690, coord_origin: 'BOTTOMLEFT' } }]
});

it.each(mixedCvCases)(
	'keeps $lang mixed-page selection and OCR separate from native mapping',
	async (c) => {
		const { original, selected, rasterOnly } = await mixedCvFixture(c);
		const baseline = await readCvLayout(original, 'pdf');
		expect(baseline.emptyPages).toEqual([]);
		expect(baseline.lines.filter((line) => line.page === originalRecoveryPage)).toMatchObject([
			{ text: c.name, precision: 'line' }
		]);
		expect(baseline.lines.some(({ text }) => text.includes(c.scannedTitle))).toBe(false);
		expect((await readCvLayout(rasterOnly, 'pdf')).emptyPages).toEqual([1]);
		expect((await PDFDocument.load(new Uint8Array(selected))).getPageCount()).toBe(1);
		const slice = await readCvLayout(selected, 'pdf');
		expect(slice.lines.map(({ page, text }) => ({ page, text }))).toEqual([
			{ page: 1, text: c.name }
		]);

		const origRoles = mapCvLayoutRoles(baseline);
		expect(origRoles).toHaveLength(1);
		expect(origRoles?.[0]).toMatchObject({
			company: c.company,
			title: c.nativeTitle,
			bullets: [c.nativeBullet]
		});

		const output = [
			anchoredBlock('role', `${c.company} | ${c.scannedDates} ${c.scannedTitle}`),
			anchoredBlock('achievement', c.scannedBullet),
			anchoredBlock('foreign-local-page', 'Do not import this.', 2)
		];
		const scored = scoreScannedRole(c, output);
		expect(scored).toMatchObject({
			fieldProbes: { company: true, title: true, dates: true },
			achievementInOrder: true,
			achievementInOneBlock: true
		});
		expect(scored.candidate.blocks.map(({ id }) => id)).toEqual(['role', 'achievement']);
		expect(attachCvRecovery(baseline, [scored.candidate]).review).toEqual([]);

		// Counterfactual for the benchmark only: explicitly select original page 2.
		// Even identical OCR from either decorative page must not enter Review.
		const recovery = attachCvRecovery({ ...baseline, emptyPages: [originalRecoveryPage] }, [
			...decorativePages.map((page) => ({ ...scored.candidate, page })),
			scored.candidate
		]);
		expect(recovery.review.map(({ page }) => page)).toEqual([originalRecoveryPage]);
		expect(recovery.review[0]?.blocks[1]?.boxes).toEqual(output[1]?.anchors.map(({ box }) => box));
		expect(recovery.layout.lines).toBe(baseline.lines);
		expect(mapCvLayoutRoles(recovery.layout)).toEqual(origRoles);
	}
);

it('does not credit a split English achievement merely because every word was recovered', () => {
	const c = mixedCvCases[0];
	const observed = [
		anchoredBlock(
			'coarse',
			`${c.company} | ${c.scannedDates} ${c.scannedTitle} Built a dashboard for the maintenance team.`
		),
		anchoredBlock('detached', 'monitoring'),
		anchoredBlock('wrong-local-page', c.scannedBullet, 2)
	];
	const exact = scoreScannedRole(c, [anchoredBlock('clean', c.scannedBullet)]);
	const split = scoreScannedRole(c, observed);
	expect(exact).toMatchObject({
		recoveredWords: 8,
		expectedWords: 8,
		achievementInOrder: true,
		achievementInOneBlock: true
	});
	expect(split).toMatchObject({
		fieldProbes: { company: true, title: true, dates: true },
		recoveredWords: 8,
		expectedWords: 8,
		achievementInOrder: false,
		achievementInOneBlock: false
	});
	expect(split.candidate.blocks.map(({ id }) => id)).toEqual(['coarse', 'detached']);
});
