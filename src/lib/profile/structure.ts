import { cryptoRandomId, emptyProfile, type Profile, type RawSource } from '$lib/domain/profile';
import { detectCvReviewSections } from './review-order';
import { pushOrJoinBullet } from '$lib/text/bullets';
import { SKILL_CATEGORY_LABELS, unglueSkillCategories } from '$lib/text/skills';

/** English + Portuguese CV section headings (exact line match). */
const SECTION_HEADERS =
	/^(experience|work experience|employment|professional experience|experiência profissional|experiencia profissional|experiência|experiencia|education|formação acadêmica|formacao academica|formação|formacao|educação|educacao|escolaridade|skills|technical skills|competências técnicas|competencias tecnicas|competências|competencias|habilidades|languages|idiomas|línguas|linguas|projects|projetos|summary|professional summary|profile|about|resumo|resumo profissional|objetivo|certifications|certificados|certificações|certificacoes|links|contact|contact details|contact information|contatos|dados de contato)\s*:?\s*$/i;

// Curated exports use these exact labels for their existing review sections.
const TEMPLATE_SECTION_ALIASES = new Map([
	['education and training', 'education'],
	['language skills', 'languages'],
	['personal skills', 'skills'],
	['skills and interests', 'skills'],
	['positions of responsibility', 'leadership'],
	['leadership & involvement', 'leadership'],
	['leadership & activities', 'leadership']
]);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
/** Prefer longer BR/intl mobiles (e.g. +55 11 91234-5678) over short digit fragments. */
const PHONE_RE =
	/(?:\+\d{1,3}[\s.-]*)?(?:\(?\d{2,3}\)?[\s./-]*)?(?:\d{4,5}[\s.-]?\d{4}|\d{3,4}[\s.-]?\d{3,4})/;
const BARE_LINK_RE =
	/(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[^\s·•|,]+|github\.com\/[^\s·•|,]+)/gi;
const MONTH =
	'(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez|feb|apr|may|aug|sep|oct|dec)[a-z]*';
const DATE_TOKEN = `(?:${MONTH}\\.?\\/?\\s*\\d{4}|\\d{4})`;
const DATE_RANGE_RE = new RegExp(
	`(${DATE_TOKEN})\\s*[–—-]\\s*(${DATE_TOKEN}|present|current|agora|atual)`,
	'i'
);
const PAREN_YEAR_RANGE_RE = /\((\d{4})\s*[–—-]\s*(\d{4}|present|current|agora|atual)\)\s*$/i;
const PAREN_SINGLE_YEAR_RE = /\((\d{4})\)\s*$/;

function splitDegreeSchool(before: string): { degree?: string; school?: string } {
	const parts = before
		.split(/\s+[—–]\s+/)
		.map((p) => p.trim())
		.filter(Boolean);
	if (parts.length >= 2) {
		return { degree: parts[0], school: parts.slice(1).join(' – ') };
	}
	return { school: before || undefined };
}

function looksLikeEducationEntry(line: string): boolean {
	return (
		/\s+[—–]\s+/.test(line) ||
		/^(pós|pos|bacharel|mestre|mestrado|doutor|técnico|tecnico|licenciatura|mba|b\.?sc|m\.?sc|ph\.?d|general standard|bachelor|master)/i.test(
			line
		)
	);
}

function parseEducationBlocks(lines: string[]) {
	const items: Profile['education'] = [];
	let current: Profile['education'][number] | null = null;

	const flush = () => {
		if (!current) return;
		if (current.school?.endsWith('(')) {
			current.school = current.school.replace(/\(\s*$/, '').trim();
		}
		items.push(current);
		current = null;
	};

	for (const line of lines) {
		const parenYears = line.match(PAREN_YEAR_RANGE_RE);
		if (parenYears) {
			const before = line
				.slice(0, parenYears.index)
				.trim()
				.replace(/[–—-]\s*$/, '')
				.trim();
			if (before) {
				flush();
				const { degree, school } = splitDegreeSchool(before);
				current = {
					id: cryptoRandomId(),
					degree,
					school: school || before,
					start: parenYears[1],
					end: parenYears[2],
					details: []
				};
			} else if (current) {
				current.start = parenYears[1];
				current.end = parenYears[2];
			}
			continue;
		}

		const singleYear = line.match(PAREN_SINGLE_YEAR_RE);
		if (singleYear) {
			const before = line
				.slice(0, singleYear.index)
				.trim()
				.replace(/[–—-]\s*$/, '')
				.trim();
			if (before) {
				flush();
				const { degree, school } = splitDegreeSchool(before);
				current = {
					id: cryptoRandomId(),
					degree,
					school: school || before,
					start: singleYear[1],
					end: singleYear[1],
					details: []
				};
			} else if (current) {
				current.start = singleYear[1];
				current.end = singleYear[1];
			}
			continue;
		}

		const range = line.match(DATE_RANGE_RE);
		if (range) {
			flush();
			const before = line.slice(0, range.index).trim();
			const { degree, school } = splitDegreeSchool(before || line);
			current = {
				id: cryptoRandomId(),
				degree,
				school: school || before || line,
				start: range[1],
				end: range[2],
				details: []
			};
			continue;
		}

		if (!current || looksLikeEducationEntry(line)) {
			flush();
			const { degree, school } = splitDegreeSchool(line);
			current = {
				id: cryptoRandomId(),
				degree,
				school: school || line,
				details: []
			};
			continue;
		}

		current.details.push(line);
	}
	flush();
	return items.filter((i) => i.school || i.degree);
}

function normalizeLines(text: string): string[] {
	return text
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((l) =>
			l
				.replace(/\t+/g, '  ')
				.replace(/\s{2,}/g, ' ')
				.trim()
		)
		.filter((l) => l.length > 0 && !/^--\s*\d+\s+of\s+\d+\s*--$/i.test(l));
}

function normalizeSectionKey(line: string): string {
	return line.replace(/:$/, '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function splitSections(lines: string[]): Map<string, string[]> {
	const map = new Map<string, string[]>();
	let current = 'header';
	map.set(current, []);

	for (const line of lines) {
		const key = line.length < 80 ? normalizeSectionKey(line) : '';
		const alias = TEMPLATE_SECTION_ALIASES.get(key);
		if (alias || (key && SECTION_HEADERS.test(line))) {
			current = alias ?? key;
			if (!map.has(current)) map.set(current, []);
			continue;
		}
		map.get(current)!.push(line);
	}
	return map;
}

function pickSection(map: Map<string, string[]>, names: string[]): string[] {
	for (const [key, value] of map) {
		if (names.some((n) => key.includes(n))) return value;
	}
	return [];
}

function splitTitleCompany(before: string): { title?: string; company?: string } {
	const parts = before
		.split(/\s+[|@·•]\s+|\s+—\s+|\s+–\s+|\s+-\s+/)
		.map((p) => p.trim())
		.filter(Boolean);
	if (parts.length >= 2) return { title: parts[0], company: parts.slice(1).join(' · ') };
	if (parts.length === 1) return { title: parts[0] };
	return {};
}

const EMPLOYER_ROW_LOCATION = /,|\b(?:remote|remoto|hybrid|h[ií]brido|on[- ]?site|presencial)\b/i;
const DATED_EMPLOYER_ROW = new RegExp(
	`^([^|]+?)\\s*\\|\\s*([^|]+?)\\s*\\|\\s*${DATE_RANGE_RE.source}\\s*$`,
	'i'
);

function parseExperienceBlocks(lines: string[]) {
	const items: Profile['experience'] = [];
	let current: Profile['experience'][number] | null = null;

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index]!;
		const range = line.match(DATE_RANGE_RE);
		const isBullet = /^[-•*·]/.test(line) || /^[–—]/.test(line);
		const next = lines[index + 1];
		const employer = next?.match(DATED_EMPLOYER_ROW);

		// Some single-column CVs print a standalone title directly above
		// “Employer | Location | Dates”. Consume the pair before a wrapped
		// bullet or the next record can absorb or mislabel either line.
		if (
			employer &&
			EMPLOYER_ROW_LOCATION.test(employer[2] ?? '') &&
			!isBullet &&
			!range &&
			line.length <= 100 &&
			!/[|.!?:]$/.test(line) &&
			!line.includes('|')
		) {
			if (current) items.push(current);
			current = {
				id: cryptoRandomId(),
				title: line,
				company: employer[1]?.trim(),
				location: employer[2]?.trim(),
				start: employer[3],
				end: employer[4],
				bullets: []
			};
			index++;
			continue;
		}

		if (isBullet && current) {
			pushOrJoinBullet(current.bullets, line);
			continue;
		}

		if (range) {
			const before = line
				.slice(0, range.index)
				.trim()
				.replace(/[|·•]\s*$/, '')
				.trim();
			if (before) {
				if (current) items.push(current);
				// PT CVs often put company left of the date range, title on the next line.
				current = {
					id: cryptoRandomId(),
					company: before,
					start: range[1],
					end: range[2],
					bullets: []
				};
			} else if (current) {
				current.start = range[1];
				current.end = range[2];
			} else {
				current = {
					id: cryptoRandomId(),
					start: range[1],
					end: range[2],
					bullets: []
				};
			}
			continue;
		}

		if (current && !current.title && line.length > 2 && line.length < 140) {
			current.title = line;
			continue;
		}

		if (
			current &&
			current.title &&
			!current.location &&
			line.length < 80 &&
			/,|\b(SP|RJ|MG|Brasil|Brazil|Campinas|São Paulo|Sao Paulo)\b/i.test(line) &&
			!/^Tecnologias:/i.test(line)
		) {
			current.location = line;
			continue;
		}

		if (!current && line.length > 2 && line.length < 120) {
			const { title, company } = splitTitleCompany(line);
			current = {
				id: cryptoRandomId(),
				title,
				company,
				bullets: []
			};
			continue;
		}

		if (current && line.length < 100 && !current.company && !/^[-•*]/.test(line)) {
			current.company = line;
			continue;
		}

		if (current) {
			// Soft-wrapped PDF lines often lack a bullet marker — join onto the prior bullet.
			pushOrJoinBullet(current.bullets, line);
		}
	}

	if (current) items.push(current);
	return items.filter((i) => i.title || i.company || i.bullets.length);
}

/** Split on commas that are not inside parentheses. */
function splitSkillDelimiters(text: string): string[] {
	const parts: string[] = [];
	let current = '';
	let depth = 0;
	for (const ch of text) {
		if (ch === '(') depth++;
		else if (ch === ')' && depth > 0) depth--;
		if (depth === 0 && /[,;|•·]/.test(ch)) {
			const trimmed = current.trim();
			if (trimmed) parts.push(trimmed);
			current = '';
			continue;
		}
		current += ch;
	}
	const tail = current.trim();
	if (tail) parts.push(tail);
	return parts;
}

function categoryPrefix(line: string): string | null {
	if (line.includes(':')) return null;
	const lower = line.toLowerCase();
	for (const label of SKILL_CATEGORY_LABELS) {
		if (lower === label) return line;
		if (lower.startsWith(`${label} `)) {
			const rest = line.slice(label.length).trim();
			const pretty = line.slice(0, label.length);
			return `${pretty}: ${rest}`;
		}
	}
	return null;
}

function splitCsvSkills(lines: string[]): string[] {
	const out: string[] = [];
	let pending: string | null = null;
	for (const raw of lines) {
		const line = raw.trim();
		if (!line) continue;
		const header = categoryPrefix(line);
		if (header && !header.includes(':') && !/[,;|•·]/.test(line)) {
			pending = header;
			continue;
		}
		const body =
			pending && header?.includes(':')
				? header
				: pending
					? `${pending}: ${line}`
					: (header ?? line);
		pending = null;
		if (body.includes(':')) {
			if (body.length > 1 && body.length < 160) out.push(body);
			continue;
		}
		for (const part of splitSkillDelimiters(body)) {
			if (part.length > 1 && part.length < 120) out.push(part);
		}
	}
	return unglueSkillCategories(out);
}

function parseCertifications(lines: string[]): string[] {
	const out: string[] = [];
	for (const line of lines) {
		if (/^concluiu|^foundational:|^technical:|^applied:/i.test(line)) continue;
		if (line.length < 8) continue;
		// Prefer title lines with issuer / year cues
		if (/[–—-]|\(\d{4}\)|AWS|Google|Coursera|Certified/i.test(line) || out.length === 0) {
			out.push(line);
		}
	}
	return out.slice(0, 20);
}

function extractLinks(text: string): string[] {
	const found = text.match(BARE_LINK_RE) ?? [];
	return [
		...new Set(
			found.map((raw) => {
				const cleaned = raw.replace(/[.,;:]+$/, '');
				return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
			})
		)
	];
}

function extractPhone(text: string): string | undefined {
	const matches = text.match(new RegExp(PHONE_RE.source, 'g'));
	if (!matches?.length) return undefined;
	// Prefer the longest match that looks like a real phone (digit count).
	const scored = matches
		.map((m) => ({ m, digits: m.replace(/\D/g, '').length }))
		.filter((x) => x.digits >= 10)
		.sort((a, b) => b.digits - a.digits);
	return (
		scored[0] ??
		matches
			.map((m) => ({ m, digits: m.replace(/\D/g, '').length }))
			.sort((a, b) => b.digits - a.digits)[0]
	)?.m;
}

function extractLocationFromHeader(header: string[]): string | undefined {
	for (const line of header.slice(0, 6)) {
		// Contact lines often mix phone · email · City — split first.
		const parts = line.split(/\s*[·•|]\s*/).map((p) => p.trim());
		for (const part of parts) {
			if (
				part.length > 3 &&
				part.length < 80 &&
				!EMAIL_RE.test(part) &&
				!BARE_LINK_RE.test(part) &&
				part.replace(/\D/g, '').length < 8 &&
				/,/.test(part)
			) {
				return part;
			}
		}
		if (EMAIL_RE.test(line) || BARE_LINK_RE.test(line)) continue;
		if (/,\s*\p{L}/u.test(line) && line.length < 80 && !EMAIL_RE.test(line)) {
			return line;
		}
	}
	return undefined;
}

export type StructureOptions = {
	source: Pick<RawSource, 'kind' | 'label' | 'excerpt'>;
	trackCvSectionOrder?: boolean;
};

/**
 * Deterministic text → Profile (no LLM). Marks gaps in needsUserInput.
 */
export function structureProfileFromText(text: string, options: StructureOptions): Profile {
	const lines = normalizeLines(text);
	const sections = splitSections(lines);
	const header = pickSection(sections, ['header']);
	const experienceLines = pickSection(sections, [
		'experience',
		'employment',
		'work',
		'experiencia',
		'experiência'
	]);
	const educationLines = pickSection(sections, [
		'education',
		'formacao',
		'formação',
		'educacao',
		'educação',
		'escolaridade'
	]);
	const skillLines = pickSection(sections, ['skill', 'competenc', 'habilidade', 'ferramenta']);
	const languageLines = pickSection(sections, ['language', 'idioma', 'lingua']);
	const summaryLines = pickSection(sections, ['summary', 'profile', 'about', 'resumo', 'objetivo']);
	const certLines = pickSection(sections, ['certif']);

	const blob = text;
	const email = blob.match(EMAIL_RE)?.[0];
	const phone = extractPhone(blob);
	const links = extractLinks(blob);

	let fullName: string | undefined;
	let headline: string | undefined;

	if (header[0] && header[0].length < 80 && !EMAIL_RE.test(header[0])) {
		fullName = header[0];
	}
	if (
		header[1] &&
		header[1].length < 120 &&
		!EMAIL_RE.test(header[1]) &&
		!PHONE_RE.test(header[1])
	) {
		headline = header[1];
	}
	const location = extractLocationFromHeader(header);

	const experience = parseExperienceBlocks(
		experienceLines.length
			? experienceLines
			: lines.filter((l) => DATE_RANGE_RE.test(l)).length
				? lines
				: []
	);
	const education = parseEducationBlocks(educationLines);
	const skills = splitCsvSkills(skillLines);
	const languages = splitCsvSkills(languageLines);
	const certifications = parseCertifications(certLines);

	const needsUserInput: string[] = [];
	if (!fullName) needsUserInput.push('identity.fullName');
	if (!experience.length) needsUserInput.push('experience');
	if (!skills.length) needsUserInput.push('skills');

	const excerpt = text.slice(0, 400);

	return emptyProfile({
		identity: { fullName, email, phone, location, headline },
		summary: summaryLines.join(' ').trim() || undefined,
		experience,
		education,
		skills,
		languages,
		links,
		certifications,
		rawSources: [
			{
				kind: options.source.kind,
				label: options.source.label,
				capturedAt: new Date().toISOString(),
				excerpt: options.source.excerpt ?? excerpt,
				...(options.trackCvSectionOrder ? { cvSectionOrder: detectCvReviewSections(sections) } : {})
			}
		],
		needsUserInput
	});
}
