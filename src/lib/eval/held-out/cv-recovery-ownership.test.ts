import { expect, it } from 'vitest';
import { attachCvRecovery } from '$lib/profile/cv-layout';
import { mapCvLayoutRoles } from '$lib/profile/cv-layout-roles';
import { sortedCvBullets } from './cv-role-score';
import {
	cases,
	pageNumber,
	readFixture,
	ocrBlock,
	scoreProposal
} from './cv-recovery-ownership-fixtures';

it.each(cases)('scores $lang recovered text separately from role ownership', async (c) => {
	for (const order of [
		[0, 1],
		[1, 0]
	]) {
		const layout = await readFixture(c, order);
		const native = mapCvLayoutRoles(layout);
		expect(native?.map(({ title }) => title)).toEqual(order.map((i) => c.titles[i]));
		expect(layout.emptyPages).toEqual([]);
		const blocks = order.map((index, slot) => ocrBlock(c.recovered[index]!, slot));
		const proposed = { page: pageNumber, origin: 'docling', blocks } as const;
		expect(attachCvRecovery(layout, [proposed]).review).toEqual([]);
		const selected = { ...layout, emptyPages: [pageNumber] };
		const wrongPage = { ...proposed, page: 1 };
		const attached = attachCvRecovery(selected, [wrongPage, proposed]);
		expect(attached.review).toEqual([proposed]);
		expect(attached.layout.lines).toBe(layout.lines);
		expect(mapCvLayoutRoles(attached.layout)).toEqual(native);

		expect(scoreProposal(layout, proposed, c)).toMatchObject({
			exactText: 2,
			unresolved: 0,
			bulletsMatched: 4,
			bulletsAssignedElsewhere: 0
		});
		const swapped = {
			...proposed,
			blocks: blocks.map((block, i) => ({
				...block,
				text: blocks[1 - i]!.text
			}))
		};
		expect(sortedCvBullets(swapped.blocks.map(({ text }) => text))).toEqual(
			sortedCvBullets(blocks.map(({ text }) => text))
		);
		expect(scoreProposal(layout, swapped, c)).toMatchObject({
			exactText: 2,
			unresolved: 0,
			bulletsMatched: 2,
			bulletsAssignedElsewhere: 2
		});

		for (const ambiguous of [
			wrongPage,
			{ ...proposed, blocks: blocks.map((b) => ({ ...b, boxes: undefined })) },
			{
				...proposed,
				blocks: blocks.map((b) => ({
					...b,
					boxes: b.boxes!.map((box) => ({ ...box, r: 410 }))
				}))
			}
		]) {
			expect(scoreProposal(layout, ambiguous, c)).toMatchObject({
				exactText: 2,
				unresolved: 2,
				bulletsMatched: 2,
				bulletsAssignedElsewhere: 0
			});
		}
	}
});
