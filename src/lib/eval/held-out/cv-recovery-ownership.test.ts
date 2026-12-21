import { execFileSync } from 'node:child_process';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { expect, it } from 'vitest';
import {
	attachCvRecovery,
	readCvLayout,
	type CvLayout,
	type CvRecoveryCandidate
} from '$lib/profile/cv-layout';
import { mapCvLayoutRoles } from '$lib/profile/cv-layout-roles';
import { normalizeCvField, scoreCvRoles, sortedCvBullets } from './cv-role-score';

const cases = [
	{
		lang: 'EN',
		heading: 'Work Experience',
		company: 'Alder Transit Lab',
		titles: ['Release Engineer', 'Quality Analyst'],
		native: ['Maintained release records.', 'Reviewed internal checklists.'],
		recovered: ['Cut staging setup from 15 to 6 minutes.', 'Verified 38 accessibility checks.']
	},
	{
		lang: 'PT-BR',
		heading: 'Experiência Profissional',
		company: 'Oficina Lua Clara',
		titles: ['Analista de Operações', 'Técnica de Qualidade'],
		native: ['Mantive registros de operação.', 'Revisei procedimentos internos.'],
		recovered: [
			'Reduzi o tempo de inspeção de 18 para 7 minutos.',
			'Validei 42 testes de regressão.'
		]
	}
];

type Fixture = (typeof cases)[number];
type Block = CvRecoveryCandidate['blocks'][number];
const pageNumber = 2;
const positions = [715, 564];

function gold(c: Fixture) {
	return c.titles.map((title, i) => ({
		company: c.company,
		title,
		start: i === 0 ? '2023' : '2020',
		end: i === 0 ? '2024' : '2022',
		bullets: [c.native[i]!, c.recovered[i]!],
		titleInArtifact: true
	}));
}

async function readFixture(c: Fixture, order: number[], images: Buffer[] = []) {
	const pdf = await PDFDocument.create();
	const font = await pdf.embedFont(StandardFonts.Helvetica);
	pdf.addPage().drawText(c.company, { x: 48, y: 780, font, size: 11 });
	const page = pdf.addPage([600, 800]);
	const line = (text: string, y: number, x = 48) => page.drawText(text, { x, y, font, size: 11 });
	line(c.heading, 780);
	const wanted = gold(c);
	for (const [slot, index] of order.entries()) {
		const role = wanted[index]!;
		const y = positions[slot]!;
		line(`${role.company} | ${role.start} - ${role.end}`, y + 20);
		line(role.title, y);
		line(`- ${c.native[index]}`, y - 16);
		line('ISO 9001', y - 34, 380);
		const image = images[slot];
		if (image)
			page.drawImage(await pdf.embedPng(image), { x: 44, y: y - 44, width: 300, height: 24 });
	}
	return readCvLayout(await pdf.save(), 'pdf');
}

function ocrBlock(text: string, slot: number): Block {
	const y = positions[slot]!;
	return {
		id: `ocr:${slot}`,
		text,
		boxes: [{ l: 48, r: 290, b: y - 40, t: y - 29, coord_origin: 'BOTTOMLEFT' }]
	};
}

// Eval only: project a review proposal into an independent role-score report.
// Never feeds the app, mutates parsed roles, or interprets new page layouts.
function scoreProposal(layout: CvLayout, proposal: CvRecoveryCandidate, c: Fixture) {
	const roles = (mapCvLayoutRoles(layout) ?? []).map((role) => ({
		...role,
		bullets: [...role.bullets]
	}));
	let unresolved = 0;
	for (const block of proposal.blocks) {
		const [box] = block.boxes ?? [];
		const owners = roles.filter(({ source }) => {
			const title = layout.lines.find(({ id }) => id === source.title);
			if (!box || block.boxes?.length !== 1 || box.coord_origin !== 'BOTTOMLEFT') return false;
			if (!title || title.page !== proposal.page || title.x === undefined || title.y === undefined)
				return false;
			// The blueprint reserves the region beneath each title for its missing
			// bullet. Refuse boxes crossing the gutter or leaving the role region.
			return (
				box.l >= title.x - 4 &&
				box.r <= title.x + 300 &&
				box.l < box.r &&
				box.b < box.t &&
				box.t <= title.y - 24 &&
				box.b >= title.y - 54
			);
		});
		if (owners.length !== 1) unresolved++;
		else owners[0]!.bullets.push(block.text);
	}
	const expectedText = new Set(c.recovered.map(normalizeCvField));
	return {
		exactText: new Set(
			proposal.blocks
				.map(({ text }) => normalizeCvField(text))
				.filter((text) => expectedText.has(text))
		).size,
		unresolved,
		...scoreCvRoles(gold(c), roles)
	};
}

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
