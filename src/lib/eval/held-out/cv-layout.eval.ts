import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, HeadingLevel, Packer, Paragraph } from 'docx';
import { PDFDocument } from 'pdf-lib';
import { expect, it } from 'vitest';
import { attachCvRecovery, readCvLayout, type CvLayout } from '$lib/profile/cv-layout';
import { mapCvLayoutRoles } from '$lib/profile/cv-layout-roles';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { structureUploadedProfile } from '$lib/profile/structure-upload';
import { foldLower } from '$lib/text/fold';
import { AI_ENGINEERING_FIXTURE_VERSION, platformCase } from './ai-engineering-fixtures';
import { attribution, scanPdf, textDocx, textPdf } from './ai-engineering-reader-fixtures';
import { scoreCvRoles } from './cv-role-score';
import { doclingAssets, doclingPython, readDoclingFixtures } from './docling-eval-runner';

async function timed<T>(bytes: Uint8Array, run: (copy: Uint8Array) => Promise<T>) {
	const samples: number[] = [];
	let output!: T;
	for (let i = 0; i < 4; i++) {
		const input = new Uint8Array(bytes);
		const start = performance.now();
		output = await run(input);
		samples.push(performance.now() - start);
	}
	return {
		output,
		warmMedianMs: Number(
			samples
				.slice(1)
				.sort((a, b) => a - b)[1]!
				.toFixed(2)
		)
	};
}

function expectedRoles() {
	return platformCase.roles.map((role) => ({
		company: role.employer,
		title: role.title,
		start: 'start' in role ? role.start : platformCase.cv.earlierStart,
		end: role.end,
		bullets: [role.achievement]
	}));
}

it('compares legacy mapping and the fast structural reader on identical CVs', async () => {
	for (const [file, kind, bytes] of [
		['base-cv.pdf', 'pdf', await textPdf(platformCase.cv.lines)],
		['two-column-cv.pdf', 'pdf', await textPdf(platformCase.cv.lines, true)],
		['base-cv.docx', 'docx', await textDocx()]
	] as const) {
		const legacy = await timed(bytes, async (input) => {
			const { text } = await extractTextFromFile(input, file);
			return structureUploadedProfile(text, { filename: file, kind, source: 'cv' }).profile;
		});
		const structured = await timed(bytes, async (input) => {
			const layout = await readCvLayout(input, kind);
			return { layout, roles: mapCvLayoutRoles(layout) };
		});
		const { layout, roles } = structured.output;
		expect(layout.emptyPages).toEqual([]);
		expect(roles).toHaveLength(2);
		expect(roles?.map(({ source: _source, ...role }) => role)).toEqual(expectedRoles());
		const gold = expectedRoles().map((role) => ({ ...role, titleInArtifact: true }));
		const legacyRoleScore = scoreCvRoles(gold, legacy.output.experience);
		const structuralRoleScore = scoreCvRoles(gold, roles ?? []);
		expect(structuralRoleScore).toMatchObject({
			rolesMatched: 2,
			titlesMatched: 2,
			dateRangesMatched: 2,
			bulletsMatched: 2,
			bulletsAssignedElsewhere: 0,
			bulletsWithUnresolvedOwner: 0
		});
		const lines = new Map(layout.lines.map((line) => [line.id, line]));
		for (const role of roles ?? []) {
			const dateLine = lines.get(role.source.companyAndDates);
			const titleLine = lines.get(role.source.title);
			expect(dateLine?.text).toContain(role.start);
			expect(dateLine?.text).toContain(role.end);
			expect(titleLine?.text).toBe(role.title);
			expect(role.source.bullets.map((id) => lines.get(id)?.text)).toEqual(
				role.bullets.map((bullet) => `- ${bullet}`)
			);
			if (kind === 'pdf') {
				expect(titleLine?.page).toBe(1);
				expect(titleLine?.x).toBeTypeOf('number');
				expect(titleLine?.y).toBeTypeOf('number');
			}
		}
		if (kind === 'docx')
			expect(layout.lines.filter(({ kind }) => kind === 'heading')).toHaveLength(3);
		process.stdout.write(
			`${JSON.stringify({
				eval: 'cv-structure-comparison-v2',
				fixtureVersion: AI_ENGINEERING_FIXTURE_VERSION,
				file,
				legacyMatchedFields: attribution(legacy.output, platformCase.cv.earlierStart),
				structuredRoles: roles?.length,
				legacyRoleScore,
				structuralRoleScore,
				legacyWarmMedianMs: legacy.warmMedianMs,
				structuredWarmMedianMs: structured.warmMedianMs
			})}\n`
		);
	}
});

it('does not borrow a role title from a distant column or map coarse OCR blocks', async () => {
	const layout = await readCvLayout(await textPdf(platformCase.cv.lines), 'pdf');
	const title = layout.lines.find(({ text }) => text === platformCase.roles[0].title)!;
	const modified = (changed: Partial<typeof title>): CvLayout => ({
		...layout,
		lines: layout.lines.map((line) => (line.id === title.id ? { ...line, ...changed } : line))
	});
	expect(mapCvLayoutRoles(modified({ x: 320 }))).toBeUndefined();
	expect(mapCvLayoutRoles(modified({ precision: 'block' }))).toBeUndefined();
});

it('retains the list semantics of a real DOCX bullet without needing a typed dash', async () => {
	const role = platformCase.roles[0];
	const bytes = await Packer.toBuffer(
		new Document({
			sections: [
				{
					children: [
						new Paragraph({ text: 'Experiência', heading: HeadingLevel.HEADING_1 }),
						new Paragraph(`${role.employer} | ${role.start} - ${role.end}`),
						new Paragraph(role.title),
						new Paragraph({ text: role.achievement, bullet: { level: 0 } })
					]
				}
			]
		})
	);
	const layout = await readCvLayout(bytes, 'docx');
	expect(layout.lines.find(({ text }) => text === role.achievement)?.kind).toBe('list');
	expect(mapCvLayoutRoles(layout)?.[0]?.bullets).toEqual([role.achievement]);
});

async function mixedPdf() {
	const pdf = await PDFDocument.create();
	for (const bytes of [await textPdf(platformCase.cv.lines), await scanPdf()]) {
		const source = await PDFDocument.load(bytes);
		for (const page of await pdf.copyPages(source, [0])) pdf.addPage(page);
	}
	return pdf.save();
}

it('queues only the blank page in a mixed PDF and never replaces the parsed roles', async () => {
	const layout = await readCvLayout(await mixedPdf(), 'pdf');
	expect(layout.emptyPages).toEqual([2]);
	const candidate = { origin: 'docling' as const, blocks: [{ id: 'b1', text: 'OCR proposal' }] };
	const changed = attachCvRecovery(layout, [
		{ ...candidate, page: 1 },
		{ ...candidate, page: 2 }
	]);
	expect(changed.layout).toBe(layout);
	expect(changed.review).toEqual([{ ...candidate, page: 2 }]);
	expect(changed.stillMissing).toEqual([]);
	expect(mapCvLayoutRoles(changed.layout)).toEqual(mapCvLayoutRoles(layout));
	expect(attachCvRecovery(layout, []).stillMissing).toEqual([2]);
});

it.skipIf(!doclingPython && !doclingAssets)(
	'runs real Docling recovery on the selected page only',
	async () => {
		if (!doclingPython || !doclingAssets)
			throw new Error('Set both INTRO_DOCLING_PYTHON and INTRO_DOCLING_ARTIFACTS');
		const original = await mixedPdf();
		const layout = await readCvLayout(new Uint8Array(original), 'pdf');
		expect(layout.emptyPages).toEqual([2]);
		const root = await mkdtemp(join(tmpdir(), 'intro-targeted-ocr-'));
		try {
			const source = await PDFDocument.load(original);
			const selected = await PDFDocument.create();
			const [page] = await selected.copyPages(source, [layout.emptyPages[0]! - 1]);
			selected.addPage(page!);
			const path = join(root, 'recovery-page-2.pdf');
			await writeFile(path, await selected.save());
			const [read] = readDoclingFixtures([path], true);
			const merged = attachCvRecovery(layout, [
				{
					page: 2,
					origin: 'docling',
					blocks: read!.blocks.map(({ id, text, anchors }) => ({
						id,
						text,
						boxes: anchors.filter(({ page }) => page === 1).map(({ box }) => box)
					}))
				}
			]);
			const recovered = merged.review
				.flatMap(({ blocks }) => blocks.map(({ text }) => text))
				.join(' ');
			expect(foldLower(recovered)).toContain(foldLower(platformCase.roles[0].achievement));
			expect(merged.stillMissing).toEqual([]);
			expect(merged.review[0]?.blocks.some(({ boxes }) => boxes?.length)).toBe(true);
			expect(merged.layout.lines.every(({ page }) => page === 1)).toBe(true);
			expect(mapCvLayoutRoles(merged.layout)?.map(({ source: _source, ...role }) => role)).toEqual(
				expectedRoles()
			);
			process.stdout.write(
				`${JSON.stringify({
					eval: 'targeted-cv-recovery',
					fixtureVersion: AI_ENGINEERING_FIXTURE_VERSION,
					requestedPages: [2],
					recoveredPages: merged.review.map(({ page }) => page),
					originalRolesPreserved: true,
					ocrFirstMs: read!.processFirstMs,
					ocrWarmMs: read!.warmMs
				})}\n`
			);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	},
	130_000
);
