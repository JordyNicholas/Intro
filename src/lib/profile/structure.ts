import { cryptoRandomId, emptyProfile, type Profile, type RawSource } from '$lib/domain/profile';
import { detectCvReviewSections } from './review-order';
import { foldLower } from '$lib/text/fold';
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
	['personal projects', 'projects'],
	['projetos pessoais', 'projetos'],
	['licenses and certifications', 'certifications'],
	['licencas e certificacoes', 'certifications'],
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

// A trailing range on a dedicated pipe row is metadata, not part of the label.
const PIPE_DATE_RANGE = new RegExp(`^${DATE_RANGE_RE.source}$`, 'i');

function datedPipeRow(line: string | undefined) {
	const cells = line?.split('|').map((cell) => cell.trim());
	if (!cells || cells.length < 2 || cells.length > 3 || cells.some((cell) => !cell)) return;
	const date = cells.at(-1)?.match(PIPE_DATE_RANGE);
	if (date) return { labels: cells.slice(0, -1), start: date[1], end: date[2] };
}

function isStandaloneLabel(line: string) {
	return (
		line.length > 2 &&
		line.length <= 120 &&
		!/^[-•*·–—]/.test(line) &&
		!/[|.!?:]$/.test(line) &&
		!line.includes('|') &&
		!DATE_RANGE_RE.test(line)
	);
}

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

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index]!;
		const next = datedPipeRow(lines[index + 1]);
		if (next?.labels.length === 1 && isStandaloneLabel(line)) {
			flush();
			current = {
				id: cryptoRandomId(),
				degree: line,
				school: next.labels[0],
				start: next.start,
				end: next.end,
				details: []
			};
			index++;
			continue;
		}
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
			const target = alias ?? key;
			// A named project block can repeat its heading as the entry's title.
			if (
				target === current &&
				(target === 'projects' || target === 'projetos') &&
				map.get(target)?.length === 0
			) {
				map.get(target)!.push(line);
				continue;
			}
			current = target;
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

function parseExperienceBlocks(lines: string[]) {
	const items: Profile['experience'] = [];
	let current: Profile['experience'][number] | null = null;
	let explicitPipeHeader = false;

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index]!;
		const row = datedPipeRow(line);
		const next = datedPipeRow(lines[index + 1]);
		const paired =
			next?.labels.length === 2 &&
			/,|\b(?:remote|remoto|hybrid|h[ií]brido|on[- ]?site|presencial)\b/i.test(
				next.labels[1] ?? ''
			) &&
			isStandaloneLabel(line)
				? next
				: undefined;
		const explicit = paired ?? (row?.labels.length === 2 ? row : undefined);
		if (explicit) {
			if (current) items.push(current);
			current = {
				id: cryptoRandomId(),
				title: paired ? line : explicit.labels[0],
				company: explicit.labels[paired ? 0 : 1],
				location: paired ? explicit.labels[1] : undefined,
				start: explicit.start,
				end: explicit.end,
				bullets: []
			};
			explicitPipeHeader = true;
			if (paired) index++;
			continue;
		}

		const range = line.match(DATE_RANGE_RE);
		const isBullet = /^[-•*·]/.test(line) || /^[–—]/.test(line);

		if (isBullet && current) {
			pushOrJoinBullet(current.bullets, line);
			continue;
		}

		if (explicitPipeHeader && current && !range) {
			// This layout has explicit record and bullet boundaries. A comma in a
			// wrapped accomplishment isn't a location, and a wrap isn't another bullet.
			const last = current.bullets.length - 1;
			if (last < 0) current.bullets.push(line);
			else current.bullets[last] += ` ${line}`;
			continue;
		}

		if (range) {
			explicitPipeHeader = false;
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

const STANDALONE_SKILL_GROUP =
	/^(?:frontend|backend|cloud|data|dados|testing|testes|devops and delivery|devops e entrega|ai tools|ferramentas de ia)$/i;

function splitGroupedSkillLists(lines: string[]): string[] | undefined {
	if (!STANDALONE_SKILL_GROUP.test(lines[0] ?? '')) return;
	let groups = 0;
	const items: string[] = [];
	let block: string[] = [];
	function flush() {
		items.push(...splitSkillDelimiters(block.join(' ').replace(/\.$/, '')));
		block = [];
	}
	for (const line of lines) {
		if (STANDALONE_SKILL_GROUP.test(line)) {
			flush();
			groups++;
		} else {
			block.push(line);
		}
	}
	flush();
	// One short label can be a real skill. Require a repeated grouping pattern.
	if (groups >= 2 && items.length >= groups && items.every((item) => item.length < 120)) {
		return [...new Set(items)];
	}
}

const CERTIFICATION_DATE = new RegExp(
	`^(${DATE_TOKEN})(?:\\s*\\((?:valid through|v[aá]lido at[eé])\\s+(${DATE_TOKEN})\\))?$`,
	'i'
);

function parseCertifications(lines: string[]): NonNullable<Profile['certifications']> {
	const out: NonNullable<Profile['certifications']> = [];
	const rows: string[] = [];
	for (const line of lines) {
		const last = rows.length - 1;
		// Join only explicit wrap cues. A capitalized issuer on the following
		// line may start a different record even without a leading bullet.
		if (last >= 0 && (/^[(&]/.test(line) || /[&,]$/.test(rows[last]!))) {
			rows[last] += ` ${line}`;
		} else {
			rows.push(line);
		}
	}
	for (let index = 0; index < rows.length; index++) {
		const line = rows[index]!;
		if (/^concluiu|^foundational:|^technical:|^applied:/i.test(line) || line.length < 8) continue;
		const cells = line.split('|').map((part) => part.trim());
		const [name, issuer, dated] = cells;
		const date = dated?.match(CERTIFICATION_DATE);
		if (cells.length === 3 && name && issuer && date) {
			out.push({ id: cryptoRandomId(), name, issuer, issued: date[1], expires: date[2] });
		} else {
			// Consecutive explicit labels belong to a named credential only when
			// the whole metadata block is unique and well formed. Preserve
			// orphaned, duplicate or ambiguous labels as text for review.
			const metadata =
				/^(issuing (?:organi[sz]ation|body)|issuer|organiza[cç][aã]o emissora|emissor|issued|emitid[oa](?: em)?|expedid[oa](?: em)?|expires?|expira(?: em)?|v[aá]lid[oa] at[eé])\s*:\s*(.*)$/iu;
			if (cells.length === 1 && !metadata.test(line) && !/[:.!?]$/.test(line)) {
				const fields: { issuer?: string; issued?: string; expires?: string } = {};
				let cursor = index + 1;
				let valid = true;
				for (; cursor < rows.length; cursor++) {
					const match = rows[cursor]!.match(metadata);
					if (!match) break;
					const key = /^(?:issuing|issuer|organiza|emissor)/i.test(match[1]!)
						? 'issuer'
						: /^(?:issued|emitid|expedid)/i.test(match[1]!)
							? 'issued'
							: 'expires';
					const value = match[2]!.trim();
					if (
						fields[key] !== undefined ||
						!value ||
						(key !== 'issuer' &&
							!new RegExp(`^(?:${MONTH}\\.?\\/?\\s*(?:de\\s+)?\\d{4}|\\d{4})$`, 'i').test(
								foldLower(value)
							))
					)
						valid = false;
					fields[key] = value;
				}
				if (cursor > index + 1 && valid) {
					out.push({ id: cryptoRandomId(), name: line.replace(/^[-•*·–—]\s+/, ''), ...fields });
					index = cursor - 1;
					continue;
				}
			}
			// Keep grouped or ambiguous credentials verbatim rather than inventing fields.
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

function extractLocationFromHeader(header: string[], headline?: string): string | undefined {
	let fallback: string | undefined;
	for (const line of header.slice(0, 6)) {
		// Contact lines often mix phone · email · City. A comma list in a
		// headline is not a location unless it has a clear geographic signal.
		for (const raw of line.split(/\s*[·•|]\s*/)) {
			const part = raw.trim().replace(/^(?:location|localiza[cç][aã]o|local):\s*/i, '');
			const fields = part.split(',').map((field) => field.trim());
			if (
				part.length < 4 ||
				part.length > 80 ||
				fields.length < 2 ||
				fields.length > 3 ||
				fields.some((field) => !/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(field))
			) {
				continue;
			}
			const region = fields.slice(1);
			if (
				region.some((field) => /^[A-Z]{2}$/.test(field)) ||
				/^(?:Brazil|Brasil|United States(?: of America)?|United Kingdom)$/i.test(region.at(-1)!)
			) {
				return part;
			}
			// Preserve standalone City, Region formats outside the headline
			// without giving them priority over a clear geographic field.
			if (line !== headline) fallback ??= part;
		}
	}
	return fallback;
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
	const location = extractLocationFromHeader(header, headline);

	const experience = parseExperienceBlocks(
		experienceLines.length
			? experienceLines
			: lines.filter((l) => DATE_RANGE_RE.test(l)).length
				? lines
				: []
	);
	// Projects have no separate field yet. Keep explicitly dated project rows
	// under their own title, without letting the section run into an employer.
	const projectLines = pickSection(sections, ['projects', 'projetos']);
	if (experienceLines.length && projectLines.some((line) => datedPipeRow(line))) {
		experience.push(...parseExperienceBlocks(projectLines));
	}
	const education = parseEducationBlocks(educationLines);
	const skills = splitGroupedSkillLists(skillLines) ?? splitCsvSkills(skillLines);
	const languages = languageLines.flatMap(splitSkillDelimiters);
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
