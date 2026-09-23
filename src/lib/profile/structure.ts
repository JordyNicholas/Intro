import { cryptoRandomId, emptyProfile, type Profile, type RawSource } from '$lib/domain/profile';

const SECTION_HEADERS =
	/^(experience|work experience|employment|professional experience|education|skills|technical skills|languages|projects|summary|profile|about|certifications|links|contact)\s*:?\s*$/i;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}/;
const URL_RE = /https?:\/\/[^\s)]+/gi;
const DATE_RANGE_RE =
	/((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4})\s*[–—-]\s*((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4}|present|current|agora)/i;

function normalizeLines(text: string): string[] {
	return text
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((l) => l.replace(/\t/g, ' ').trim())
		.filter((l) => l.length > 0);
}

function splitSections(lines: string[]): Map<string, string[]> {
	const map = new Map<string, string[]>();
	let current = 'header';
	map.set(current, []);

	for (const line of lines) {
		if (SECTION_HEADERS.test(line)) {
			current = line.replace(/:$/, '').trim().toLowerCase();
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

	for (const line of lines) {
		const range = line.match(DATE_RANGE_RE);
		const isBullet = /^[-•*·]/.test(line) || /^[–—]/.test(line);

		if (isBullet && current) {
			current.bullets.push(line.replace(/^[-•*·–—]\s*/, '').trim());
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
				const { title, company } = splitTitleCompany(before);
				current = {
					id: cryptoRandomId(),
					title,
					company,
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
			current.bullets.push(line.replace(/^[-•*·–—]\s*/, '').trim());
		}
	}

	if (current) items.push(current);
	return items.filter((i) => i.title || i.company || i.bullets.length);
}

function parseEducationBlocks(lines: string[]) {
	const items: Profile['education'] = [];
	let current: Profile['education'][number] | null = null;

	for (const line of lines) {
		const range = line.match(DATE_RANGE_RE);
		if (range) {
			if (current) items.push(current);
			const before = line.slice(0, range.index).trim();
			current = {
				id: cryptoRandomId(),
				school: before || line,
				start: range[1],
				end: range[2],
				details: []
			};
			continue;
		}
		if (!current) {
			current = { id: cryptoRandomId(), school: line, details: [] };
		} else if (!current.degree) {
			current.degree = line;
		} else {
			current.details.push(line);
		}
	}
	if (current) items.push(current);
	return items;
}

function splitCsvSkills(lines: string[]): string[] {
	const joined = lines.join(' ');
	return joined
		.split(/[,;|•·]/)
		.map((s) => s.trim())
		.filter((s) => s.length > 1 && s.length < 60);
}

export type StructureOptions = {
	source: Omit<RawSource, 'capturedAt' | 'excerpt'> & { excerpt?: string };
};

/**
 * Deterministic text → Profile (no LLM). Marks gaps in needsUserInput.
 */
export function structureProfileFromText(text: string, options: StructureOptions): Profile {
	const lines = normalizeLines(text);
	const sections = splitSections(lines);
	const header = pickSection(sections, ['header']);
	const experienceLines = pickSection(sections, ['experience', 'employment', 'work']);
	const educationLines = pickSection(sections, ['education']);
	const skillLines = pickSection(sections, ['skill']);
	const languageLines = pickSection(sections, ['language']);
	const summaryLines = pickSection(sections, ['summary', 'profile', 'about']);

	const blob = text;
	const email = blob.match(EMAIL_RE)?.[0];
	const phone = blob.match(PHONE_RE)?.[0];
	const links = [...new Set(blob.match(URL_RE) ?? [])];

	let fullName: string | undefined;
	let headline: string | undefined;
	let location: string | undefined;

	if (header[0] && header[0].length < 80 && !EMAIL_RE.test(header[0])) {
		fullName = header[0];
	}
	if (header[1] && header[1].length < 120 && !EMAIL_RE.test(header[1])) {
		headline = header[1];
	}
	for (const line of header.slice(0, 6)) {
		if (/,\s*[A-Z]/.test(line) && line.length < 80 && !EMAIL_RE.test(line) && line !== fullName) {
			location = line;
			break;
		}
	}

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
		rawSources: [
			{
				kind: options.source.kind,
				label: options.source.label,
				capturedAt: new Date().toISOString(),
				excerpt: options.source.excerpt ?? excerpt
			}
		],
		needsUserInput
	});
}
