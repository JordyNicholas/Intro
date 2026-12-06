import { readFile } from 'node:fs/promises';
import { Document, HeadingLevel, Packer, Paragraph } from 'docx';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { Profile } from '$lib/domain/profile';
import { expect } from 'vitest';
import { platformCase } from './ai-engineering-fixtures';

export async function textPdf(lines: readonly string[], twoColumn = false) {
	const pdf = await PDFDocument.create();
	const font = await pdf.embedFont(StandardFonts.Helvetica);
	const page = pdf.addPage([595.28, 841.89]);
	for (const [i, line] of lines.entries()) {
		const right = twoColumn && i >= 13;
		const x = right ? 310 : 32;
		const y = page.getHeight() - 40 - (right ? i - 11 : i) * 14;
		expect(font.widthOfTextAtSize(line, 8)).toBeLessThan(260);
		page.drawText(line, { x, y, size: 8, font });
	}
	return pdf.save();
}

export async function scanPdf() {
	const imageBytes = await readFile(new URL('./assets/synthetic-cv-scan.png', import.meta.url));
	const pdf = await PDFDocument.create();
	const page = pdf.addPage([595.28, 841.89]);
	const image = await pdf.embedPng(imageBytes);
	page.drawImage(image, { x: 0, y: 400, width: 595.28, height: 441.21 });
	return pdf.save();
}

export async function textDocx() {
	const headings = new Set(['Formação acadêmica', 'Experiência', 'Certificações']);
	const children = platformCase.cv.lines.map(
		(text) =>
			new Paragraph({ text, heading: headings.has(text) ? HeadingLevel.HEADING_1 : undefined })
	);
	return Packer.toBuffer(new Document({ sections: [{ children }] }));
}

export function attribution(profile: Profile, start: string) {
	const { roles, certification } = platformCase;
	const [later, earlier] = roles;
	const byTitle = (title: string) => profile.experience.find((role) => role.title === title);
	const laterRole = byTitle(later.title);
	const earlierRole = byTitle(earlier.title);
	return {
		laterEmployer: laterRole?.company === later.employer,
		laterDates: laterRole?.start === later.start && laterRole.end === later.end,
		laterAchievement: laterRole?.bullets.includes(later.achievement) ?? false,
		earlierEmployer: earlierRole?.company === earlier.employer,
		earlierDates: earlierRole?.start === start && earlierRole.end === earlier.end,
		earlierAchievement: earlierRole?.bullets.includes(earlier.achievement) ?? false,
		noCrossRoleTransfer:
			profile.experience.filter(({ bullets }) => bullets.includes(later.achievement)).length ===
				Number(laterRole?.bullets.includes(later.achievement) ?? false) &&
			profile.experience.filter(({ bullets }) => bullets.includes(earlier.achievement)).length ===
				Number(earlierRole?.bullets.includes(earlier.achievement) ?? false),
		certificationMetadata:
			profile.certifications?.some(
				(item) =>
					typeof item === 'object' &&
					item.name === certification.name &&
					item.issuer === certification.issuer &&
					item.issued === certification.issued
			) ?? false
	};
}
