import { readFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { CvRecoveryCandidate } from '$lib/profile/cv-layout';
import type { DoclingBlock } from './docling-eval-runner';

export const mixedCvVersion = 'cv-mixed-page-v1';
export const originalRecoveryPage = 2;
export const decorativePages = [3, 4] as const;

export const mixedCvCases = [
	{
		lang: 'en',
		name: 'Alex Example',
		heading: 'Experience',
		company: 'North Quay Workshop',
		nativeDates: 'Jan 2023 - Dec 2024',
		nativeTitle: 'Platform Engineer',
		nativeBullet: 'Automated staging releases using TypeScript.',
		scannedDates: 'Jan 2021 - Dec 2022',
		scannedTitle: 'Systems Analyst',
		scannedBullet: 'Built a monitoring dashboard for the maintenance team.'
	},
	{
		lang: 'pt',
		name: 'Luisa Exemplo',
		heading: 'Experiência',
		company: 'Estaleiro Ipê',
		nativeDates: 'janeiro de 2023 - dezembro de 2024',
		nativeTitle: 'Engenheira de Plataforma',
		nativeBullet: 'Automatizei a publicação de versões em homologação.',
		scannedDates: 'janeiro de 2021 - dezembro de 2022',
		scannedTitle: 'Analista de Sistemas',
		scannedBullet: 'Criei painéis de manutenção para o atendimento.'
	}
] as const;

export type MixedCvCase = (typeof mixedCvCases)[number];

export async function mixedCvFixture(fixture: MixedCvCase) {
	const pdf = await PDFDocument.create();
	const font = await pdf.embedFont(StandardFonts.Helvetica);
	// Only fictional text is embedded in these raster fixtures. There is no hidden text layer.
	const png = await readFile(
		new URL(`./assets/cv-mixed-${fixture.lang}-raster.png`, import.meta.url)
	);
	const scan = await pdf.embedPng(png);
	const addPage = () => pdf.addPage([595.28, 841.89]);
	function draw(page: ReturnType<typeof addPage>, lines: readonly string[], top = 795) {
		for (const [i, line] of lines.entries()) {
			page.drawText(line, { x: 40, y: top - i * 21, size: 12, font });
		}
	}

	draw(addPage(), [
		fixture.name,
		fixture.heading,
		`${fixture.company} | ${fixture.nativeDates}`,
		fixture.nativeTitle,
		`- ${fixture.nativeBullet}`
	]);
	const hybrid = addPage();
	draw(hybrid, [fixture.name]);
	hybrid.drawImage(scan, { x: 40, y: 115, width: 510, height: 605 });

	const logo = addPage();
	draw(logo, [fixture.name, 'TypeScript, PostgreSQL', '2024']);
	logo.drawImage(scan, { x: 523, y: 776, width: 17, height: 20 });

	const graphic = addPage();
	// This page already has a complete selectable body despite a large raster. It is
	// a negative control for OCR based solely on the size or presence of an image.
	draw(graphic, [
		fixture.name,
		fixture.lang === 'pt' ? 'Competências' : 'Skills',
		'TypeScript, PostgreSQL',
		fixture.lang === 'pt' ? 'Idiomas' : 'Languages',
		fixture.lang === 'pt' ? 'Português: nativo' : 'English: native',
		'2024'
	]);
	graphic.drawImage(scan, { x: 40, y: 18, width: 510, height: 605 });

	const selected = await PDFDocument.create();
	const [originalPage] = await selected.copyPages(pdf, [originalRecoveryPage - 1]);
	selected.addPage(originalPage!);

	// A version without any native text is the positive control for the current
	// blank-page rule, using the very same scan as the mixed fixture.
	const raster = await PDFDocument.create();
	// Do not retain page 2's selectable header: draw the scan on a fresh page.
	const rasterScan = await raster.embedPng(png);
	raster.addPage([595.28, 841.89]).drawImage(rasterScan, {
		x: 40,
		y: 115,
		width: 510,
		height: 605
	});

	return {
		original: await pdf.save(),
		selected: await selected.save(),
		rasterOnly: await raster.save()
	};
}

const fold = (text: string) =>
	text.normalize('NFKD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const words = (text: string): string[] => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];

export function scoreScannedRole(fixture: MixedCvCase, blocks: readonly DoclingBlock[]) {
	const anchored = blocks.flatMap((block) => {
		// Docling sees a one-page PDF. Only its local page 1 may be mapped back
		// to the selected original page. Never count an unanchored block.
		const boxes = block.anchors.filter((anchor) => anchor.page === 1).map((anchor) => anchor.box);
		return boxes.length ? [{ id: block.id, text: block.text, boxes }] : [];
	});
	const stitched = anchored.map(({ text }) => fold(text)).join(' ');
	const remaining = words(stitched);
	const target = words(fixture.scannedBullet);
	let recoveredWords = 0;
	for (const word of target) {
		const i = remaining.indexOf(word);
		if (i !== -1) {
			remaining.splice(i, 1);
			recoveredWords++;
		}
	}
	const candidate: CvRecoveryCandidate = {
		page: originalRecoveryPage,
		origin: 'docling',
		blocks: anchored
	};

	return {
		candidate,
		fieldProbes: {
			company: stitched.includes(fold(fixture.company)),
			title: stitched.includes(fold(fixture.scannedTitle)),
			dates: stitched.includes(fold(fixture.scannedDates))
		},
		recoveredWords,
		expectedWords: target.length,
		achievementInOrder: stitched.includes(fold(fixture.scannedBullet)),
		achievementInOneBlock: anchored.some(({ text }) =>
			fold(text).includes(fold(fixture.scannedBullet))
		)
	};
}
