import { execFileSync } from 'node:child_process';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { expect, it } from 'vitest';
import { attachCvRecovery, type CvRecoveryCandidate } from '$lib/profile/cv-layout';
import { mapCvLayoutRoles } from '$lib/profile/cv-layout-roles';
import {
	cases,
	pageNumber,
	positions,
	readFixture,
	scoreProposal
} from './cv-recovery-ownership-fixtures';

type Block = CvRecoveryCandidate['blocks'][number];

async function scanStrip(text: string) {
	const pdf = await PDFDocument.create();
	const font = await pdf.embedFont(StandardFonts.Helvetica);
	pdf.addPage([300, 24]).drawText(text, { x: 4, y: 10, size: 11, font });
	return execFileSync('pdftoppm', ['-png', '-singlefile', '-r', '216', '-'], {
		input: await pdf.save(),
		timeout: 5_000
	});
}

function readStrip(image: Buffer, language: string, slot: number): Block {
	const tsv = execFileSync(
		'tesseract',
		['stdin', 'stdout', '-l', language, '--psm', '7', '-c', 'tessedit_create_tsv=1'],
		{
			input: image,
			encoding: 'utf8',
			timeout: 5_000
		}
	);
	const words = tsv
		.trimEnd()
		.split('\n')
		.slice(1)
		.map((line) => line.split('\t'))
		.filter((row) => row[0] === '5' && row[11]?.trim());
	const rects = words.map((row) => row.slice(6, 10).map(Number));
	const top = positions[slot]! - 20;
	const scale = 216 / 72;
	return {
		id: `ocr:strip:${slot}`,
		text: words.map((row) => row[11]).join(' '),
		boxes: rects.length
			? [
					{
						l: 44 + Math.min(...rects.map(([x]) => x!)) / scale,
						r: 44 + Math.max(...rects.map(([x, , w]) => x! + w!)) / scale,
						t: top - Math.min(...rects.map(([, y]) => y!)) / scale,
						b: top - Math.max(...rects.map(([, y, , h]) => y! + h!)) / scale,
						coord_origin: 'BOTTOMLEFT'
					}
				]
			: []
	};
}

it.skipIf(process.env.INTRO_TESSERACT_OWNERSHIP !== '1').each(cases)(
	'recovers actual $lang raster strips without making them native role evidence',
	async (c) => {
		const order = [1, 0];
		const images = await Promise.all(order.map((i) => scanStrip(c.recovered[i]!)));
		const layout = await readFixture(c, order, images);
		expect(layout.emptyPages).toEqual([]);
		expect(layout.lines.some(({ text }) => c.recovered.includes(text))).toBe(false);
		const native = mapCvLayoutRoles(layout);
		expect(native?.map(({ bullets }) => bullets)).toEqual(order.map((i) => [c.native[i]]));
		const blocks = images.map((image, slot) =>
			readStrip(image, c.lang === 'EN' ? 'eng' : 'por', slot)
		);
		const proposal = { page: pageNumber, origin: 'docling', blocks } as const;
		// Replay Tesseract output through the existing review envelope. No Docling inference in this arm.
		const attached = attachCvRecovery({ ...layout, emptyPages: [pageNumber] }, [proposal]);
		expect(attached.review).toEqual([proposal]);
		expect(mapCvLayoutRoles(attached.layout)).toEqual(native);
		expect(scoreProposal(layout, proposal, c)).toMatchObject({
			exactText: 2,
			unresolved: 0,
			bulletsMatched: 4,
			bulletsAssignedElsewhere: 0
		});
	},
	25_000
);
