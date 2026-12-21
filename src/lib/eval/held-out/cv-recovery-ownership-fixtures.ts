import { PDFDocument, StandardFonts } from 'pdf-lib';
import { readCvLayout, type CvLayout, type CvRecoveryCandidate } from '$lib/profile/cv-layout';
import { mapCvLayoutRoles } from '$lib/profile/cv-layout-roles';
import { normalizeCvField, scoreCvRoles } from './cv-role-score';

export const cases = [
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
export const pageNumber = 2;
export const positions = [715, 564];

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

export async function readFixture(c: Fixture, order: number[], images: Buffer[] = []) {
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

export function ocrBlock(text: string, slot: number): Block {
	const y = positions[slot]!;
	return {
		id: `ocr:${slot}`,
		text,
		boxes: [{ l: 48, r: 290, b: y - 40, t: y - 29, coord_origin: 'BOTTOMLEFT' }]
	};
}

// Eval only: project a review proposal into an independent role-score report.
// Never feeds the app, mutates parsed roles, or interprets new page layouts.
export function scoreProposal(layout: CvLayout, proposal: CvRecoveryCandidate, c: Fixture) {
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
