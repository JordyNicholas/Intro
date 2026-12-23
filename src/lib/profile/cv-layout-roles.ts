import { foldLower } from '$lib/text/fold';
import type { Profile } from '$lib/domain/profile';
import type { CvLayout, CvLayoutLine } from './cv-layout';

const SECTION =
	/^(?:experience|work experience|employment|professional experience|experiencia(?: profissional)?)$/;
const OTHER =
	/^(?:education|formacao(?: academica)?|educacao|escolaridade|skills|technical skills|competencias(?: tecnicas)?|habilidades|languages|idiomas|summary|resumo(?: profissional)?|certifications|certificados|certificacoes|projects|projetos|links|contact|contato|contatos)$/;
const MONTH =
	'(?:jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)[a-zç]*';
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

// Only complete, unambiguous sections are eligible for the production upload.
// Keep the experimental mapper useful for diagnostics without treating a partial
// or multi-page structural candidate as permission to replace legacy values.
function normalizedLine(text: string) {
	return text.replace(/\s+/g, ' ').trim();
}

function sectionKey(text: string) {
	return foldLower(normalizedLine(text)).replace(/:\s*$/, '');
}

function explicitSection(text: string): string[] | undefined {
	const lines = text.split(/\r?\n/).map(normalizedLine).filter(Boolean);
	const positions = lines.flatMap((line, index) => (SECTION.test(sectionKey(line)) ? [index] : []));
	if (
		positions.length !== 1 ||
		lines.some((line) =>
			/^(?:projects|projetos|personal projects|projetos pessoais)$/.test(sectionKey(line))
		)
	)
		return;
	const body: string[] = [];
	for (const line of lines.slice(positions[0]! + 1)) {
		if (OTHER.test(sectionKey(line))) break;
		body.push(line);
	}
	return body;
}

const ROLE_TITLE =
	/\b(?:engineer|developer|analyst|architect|manager|specialist|consultant|designer|coordinator|technician|assistant|director|engenheir[oa]|desenvolvedor[a]?|analista|arquitet[oa]|gerente|especialista|consultor[a]?|coordenador[a]?|tecnic[oa]|assistente|diretor[a]?)\b/;
const MONTH_NAMES = [
	/^(?:jan(?:uary|eiro)?)$/,
	/^(?:feb(?:ruary)?|fev(?:ereiro)?)$/,
	/^(?:mar(?:ch|co)?)$/,
	/^(?:apr(?:il)?|abr(?:il)?)$/,
	/^(?:may|mai(?:o)?)$/,
	/^(?:jun(?:e|ho)?)$/,
	/^(?:jul(?:y|ho)?)$/,
	/^(?:aug(?:ust)?|ago(?:sto)?)$/,
	/^(?:sep(?:tember)?|set(?:embro)?)$/,
	/^(?:oct(?:ober)?|out(?:ubro)?)$/,
	/^(?:nov(?:ember|embro)?)$/,
	/^(?:dec(?:ember)?|dez(?:embro)?)$/
];

function dateKey(text: string): { year: number; month?: number } | undefined {
	const match = foldLower(text).match(/^(?:([a-z]+)[./]?\s*(?:de\s+)?)?((?:19|20|21)\d{2})$/);
	if (!match) return;
	const month = match[1] ? MONTH_NAMES.findIndex((name) => name.test(match[1]!)) + 1 : undefined;
	if (month === 0) return;
	return { year: Number(match[2]), month };
}

function validPeriod(start: string, end: string) {
	const a = dateKey(start);
	const b = dateKey(end);
	if (!a) return false;
	if (!b) return /^(?:present|current|atual|agora|o momento)$/.test(foldLower(end));
	return a.year < b.year || (a.year === b.year && (!a.month || !b.month || a.month <= b.month));
}

export function mayHaveDatedEmployerRoles(text: string): boolean {
	const body = explicitSection(text);
	return !!body && body.filter((line) => DATED_EMPLOYER.test(line)).length >= 2;
}

export function mapCompleteDatedEmployerRoles(
	layout: CvLayout,
	text: string
): CvRoleCandidate[] | undefined {
	const flat = explicitSection(text);
	if (!flat || !mayHaveDatedEmployerRoles(text)) return;
	if (
		layout.emptyPages.length ||
		(layout.kind === 'pdf' && new Set(layout.lines.map((line) => line.page)).size !== 1)
	)
		return;
	const headings = layout.lines.filter((line) => heading(line) === 'experience');
	if (headings.length !== 1) return;
	const section = headings[0]!;
	if (section.precision !== 'line' || (layout.kind === 'docx' && section.container !== 'body'))
		return;
	const body: CvLayoutLine[] = [];
	for (const line of layout.lines.slice(layout.lines.indexOf(section) + 1)) {
		if (heading(line) === 'other') break;
		if (line.precision !== 'line' || !sameLane(section, line, 28)) return;
		body.push(line);
	}
	if (
		body.length !== flat.length ||
		body.some((line, index) => normalizedLine(line.text) !== flat[index])
	)
		return;
	const roles = mapCvLayoutRoles({ ...layout, lines: [section, ...body] });
	if (
		!roles ||
		roles.length < 2 ||
		roles.length !== flat.filter((line) => DATED_EMPLOYER.test(line)).length
	)
		return;
	const anchors: string[] = [];
	for (const role of roles) {
		if (
			!role.bullets.length ||
			role.bullets.some((bullet) => !bullet.trim()) ||
			!validPeriod(role.start, role.end) ||
			!ROLE_TITLE.test(foldLower(role.title)) ||
			ROLE_TITLE.test(foldLower(role.company))
		)
			return;
		anchors.push(role.source.companyAndDates, role.source.title, ...role.source.bullets);
	}
	if (new Set(anchors).size !== body.length || anchors.some((id, index) => id !== body[index]?.id))
		return;
	return roles;
}

/** Only repair missing or visibly malformed legacy roles; a complete, plausible
 * previous mapping is not overwritten by this narrower structural interpretation. */
export function shouldRecoverDatedEmployerRoles(
	legacy: Profile['experience'],
	candidates: CvRoleCandidate[]
): boolean {
	if (!legacy.length) return true;
	const malformed = legacy.some(
		(role) =>
			!role.title ||
			!role.company ||
			!role.start ||
			!role.end ||
			/\b(?:19|20|21)\d{2}\b.*\b(?:19|20|21)\d{2}\b/.test(role.company)
	);
	if (!malformed || legacy.length > candidates.length) return false;
	// Any well-formed legacy entry must be preserved exactly, including location.
	return legacy.every((role) => {
		if (role.location) return false;
		if (
			!role.title ||
			!role.company ||
			!role.start ||
			!role.end ||
			/\b(?:19|20|21)\d{2}\b.*\b(?:19|20|21)\d{2}\b/.test(role.company)
		)
			return true;
		return candidates.some(
			(candidate) =>
				candidate.company === role.company &&
				candidate.title === role.title &&
				candidate.start === role.start &&
				candidate.end === role.end &&
				JSON.stringify(candidate.bullets) === JSON.stringify(role.bullets)
		);
	});
}
