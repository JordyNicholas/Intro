import type { Profile } from '$lib/domain/profile';
import { foldLower } from '$lib/text/fold';
import type { CvLayout, CvLayoutLine } from './cv-layout';

const EXPERIENCE = /^experiencia(?: profissional)?$/;
const NEXT_SECTION =
	/^(?:formacao(?: academica)?|educacao|escolaridade|habilidades|competencias(?: tecnicas)?|idiomas|linguas|certificacoes|certificados|projetos|links|contatos?|resumo(?: profissional)?|objetivo|skills|education|languages|certifications)$/;
const PT_MONTH =
	'(?:jan(?:eiro)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)';
const YEAR = '(?:19|20|21)\\d{2}';
const DATE = `(?:${YEAR}-(?:0[1-9]|1[0-2])|(?:${PT_MONTH}(?:\\.|/)?(?:\\s+de)?\\s*)?${YEAR})`;
const RANGE = new RegExp(`^(${DATE})\\s*[–—-]\\s*(${DATE}|atual|presente|o momento)$`);
const TITLE =
	/^(?:analista|arquiteto|arquiteta|assistente|auxiliar|consultor|consultora|coordenador|coordenadora|desenvolvedor|desenvolvedora|diretor|diretora|engenheiro|engenheira|especialista|estagiario|estagiaria|gerente|lider|operador|operadora|supervisor|supervisora|tecnico|tecnica)(?:\s|$)/;
const BULLET = /^[-•*·–—]\s+/;

function key(text: string) {
	return foldLower(text.trim()).replace(/:\s*$/, '');
}

function range(text: string): [string, string] | undefined {
	const original = text.normalize('NFC');
	const match = RANGE.exec(foldLower(original));
	if (!match) return;
	// Use the original text for display. Folding only removes marks and case here.
	const start = original.slice(0, match[1]!.length);
	const end = original.slice(-match[2]!.length);
	const startYear = start.match(/(?:19|20|21)\d{2}/)?.[0];
	const endYear = end.match(/(?:19|20|21)\d{2}/)?.[0];
	if (startYear && endYear && +startYear > +endYear) return;
	return [start, end];
}

/** Cheap shortlist for a second read. Other uploads keep the single-reader path. */
export function mayHaveStackedPtRoles(text: string) {
	let inExperience = false;
	let dates = 0;
	for (const line of text.split(/\r?\n/)) {
		const clean = line.trim();
		const normalized = key(clean);
		if (EXPERIENCE.test(normalized)) inExperience = true;
		else if (inExperience && NEXT_SECTION.test(normalized)) return false;
		else if (inExperience && clean.length <= 80 && range(clean) && ++dates >= 2) return true;
	}
	return false;
}

function onMargin(anchor: CvLayoutLine, line: CvLayoutLine) {
	if (anchor.x === undefined) return true;
	return line.x !== undefined && Math.abs(anchor.x - line.x) <= 4;
}

function justBelow(previous: CvLayoutLine, line: CvLayoutLine, maxGap: number) {
	if (line.container !== previous.container) return false;
	if (previous.y === undefined) return true;
	return line.y !== undefined && previous.y > line.y && previous.y - line.y <= maxGap;
}

function plainHeader(line: CvLayoutLine) {
	return (
		line.kind === 'text' &&
		line.text.length >= 3 &&
		line.text.length <= 100 &&
		/\p{L}/u.test(line.text) &&
		!/[.!?:;]$/.test(line.text) &&
		!/[|@]/.test(line.text) &&
		!range(line.text)
	);
}

/**
 * Accept only a complete, repeated employer → title → dates → list shape.
 * A partial match cannot overwrite an otherwise useful legacy import.
 */
export function mapStackedPtRoles(
	layout: CvLayout
): Omit<Profile['experience'][number], 'id'>[] | undefined {
	const lines = layout.lines;
	const headings = lines.filter((line) => line.kind !== 'list' && EXPERIENCE.test(key(line.text)));
	const heading = headings[0];
	if (headings.length !== 1 || !heading || heading.precision !== 'line') return;

	const body: CvLayoutLine[] = [];
	for (const line of lines.slice(lines.indexOf(heading) + 1)) {
		if (
			line.precision === 'line' &&
			line.kind !== 'list' &&
			onMargin(heading, line) &&
			NEXT_SECTION.test(key(line.text))
		)
			break;
		if (
			line.precision !== 'line' ||
			(layout.kind === 'docx' && line.container !== heading.container)
		)
			return;
		body.push(line);
	}

	const roles: Omit<Profile['experience'][number], 'id'>[] = [];
	let index = 0;
	let previous = heading;
	while (index < body.length) {
		const [company, title, dates, firstBullet] = body.slice(index, index + 4);
		if (!company || !title || !dates || !firstBullet) return;
		const samePageOrNext = previous.page !== undefined && company.page === previous.page + 1;
		const period = range(dates.text);
		if (
			!period ||
			!plainHeader(company) ||
			TITLE.test(key(company.text)) ||
			!plainHeader(title) ||
			!TITLE.test(key(title.text)) ||
			dates.kind !== 'text' ||
			!onMargin(heading, company) ||
			!onMargin(company, title) ||
			!onMargin(company, dates) ||
			(!samePageOrNext && !justBelow(previous, company, 60)) ||
			!justBelow(company, title, 30) ||
			!justBelow(title, dates, 30) ||
			firstBullet.kind !== 'list'
		)
			return;

		const bullets: string[] = [];
		index += 3;
		previous = dates;
		let bulletStart: CvLayoutLine | undefined;
		for (; index < body.length; index++) {
			const line = body[index]!;
			if (
				line.kind === 'list' &&
				justBelow(previous, line, 35) &&
				(line.x === undefined ||
					(company.x !== undefined && line.x >= company.x - 4 && line.x <= company.x + 30))
			) {
				const text = line.text.replace(BULLET, '').trim();
				if (!text) return;
				bulletStart = line;
				bullets.push(text);
			} else if (
				bulletStart?.x !== undefined &&
				line.x !== undefined &&
				line.x - bulletStart.x >= 6 &&
				line.x - bulletStart.x <= 26 &&
				line.kind === 'text' &&
				!range(line.text) &&
				justBelow(previous, line, 24)
			) {
				// PDF hanging indent is an observable continuation, not a guessed new bullet.
				bullets[bullets.length - 1] += ` ${line.text}`;
			} else {
				break;
			}
			previous = line;
		}
		if (!bullets.length) return;
		roles.push({
			company: company.text,
			title: title.text,
			start: period[0],
			end: period[1],
			bullets
		});
	}

	return roles.length >= 2 ? roles : undefined;
}
