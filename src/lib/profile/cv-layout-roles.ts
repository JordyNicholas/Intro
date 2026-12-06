import { foldLower } from '$lib/text/fold';
import type { CvLayout, CvLayoutLine } from './cv-layout';

const SECTION =
	/^(?:experience|work experience|employment|professional experience|experiencia(?: profissional)?)$/;
const OTHER =
	/^(?:education|formacao(?: academica)?|educacao|escolaridade|skills|technical skills|competencias(?: tecnicas)?|habilidades|languages|idiomas|summary|resumo(?: profissional)?|certifications|certificados|certificacoes|projects|projetos|links|contact|contato|contatos)$/;
const MONTH =
	'(?:jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)[a-z]*';
const DATE = `(?:${MONTH}(?:\\.|/)?(?:\\s+de)?\\s*\\d{4}|\\d{4})`;
const DATED_EMPLOYER = new RegExp(
	`^([^|]{2,110})\\s*\\|\\s*(${DATE})\\s*[–—-]\\s*(${DATE}|present|current|atual|agora|o momento)$`,
	'i'
);
const NOTE = /^[-•*·–—]\s*/;

export type CvRoleCandidate = {
	company: string;
	title: string;
	start: string;
	end: string;
	bullets: string[];
	source: { companyAndDates: string; title: string; bullets: string[] };
};

function heading(line: CvLayoutLine) {
	const text = foldLower(line.text).replace(/:\s*$/, '');
	if (SECTION.test(text)) return 'experience';
	if (line.kind === 'heading' || OTHER.test(text)) return 'other';
}

function sameLane(heading: CvLayoutLine, line: CvLayoutLine, tolerance = 28) {
	return (
		heading.container === line.container &&
		(heading.x === undefined || (line.x !== undefined && Math.abs(heading.x - line.x) <= tolerance))
	);
}

function nextTo(previous: CvLayoutLine, line: CvLayoutLine) {
	if (!sameLane(previous, line)) return false;
	if (previous.y === undefined) return true;
	return line.y !== undefined && previous.y > line.y && previous.y - line.y <= 36;
}

/** A deliberately narrow mapper. Abandon ambiguous sections rather than guessing from order. */
export function mapCvLayoutRoles(layout: CvLayout): CvRoleCandidate[] | undefined {
	const lines = layout.lines;
	const headings = lines.filter(
		(line) => line.precision === 'line' && heading(line) === 'experience'
	);
	if (!headings.length) return undefined;
	const roles: CvRoleCandidate[] = [];
	for (const section of headings) {
		let current: CvRoleCandidate | undefined;
		let prior: CvLayoutLine = section;
		let dated: CvLayoutLine | undefined;
		for (const line of lines.slice(lines.indexOf(section) + 1)) {
			if (line.container !== section.container) break;
			if (!sameLane(section, line, 42)) continue;
			if (heading(line)) break;
			if (line.precision !== 'line') return undefined;
			const employer = line.kind === 'list' ? null : line.text.match(DATED_EMPLOYER);
			if (employer && !dated) {
				if (current) roles.push(current);
				current = undefined;
				dated = line;
			} else if (dated) {
				if (
					!nextTo(dated, line) ||
					line.kind === 'list' ||
					employer ||
					line.text.length > 100 ||
					/[.!?]$/.test(line.text)
				)
					return undefined;
				const [, company, start, end] = dated.text.match(DATED_EMPLOYER)!;
				current = {
					company: company!.trim(),
					title: line.text,
					start: start!,
					end: end!,
					bullets: [],
					source: { companyAndDates: dated.id, title: line.id, bullets: [] }
				};
				dated = undefined;
			} else if (current && line.kind === 'list' && nextTo(prior, line)) {
				current.bullets.push(line.text.replace(NOTE, ''));
				current.source.bullets.push(line.id);
			} else {
				// No spanning pages, merging of unrelated columns, or guessing a wrapped bullet.
				return undefined;
			}
			prior = line;
		}
		if (dated || !current) return undefined;
		roles.push(current);
	}
	return roles.length ? roles : undefined;
}
