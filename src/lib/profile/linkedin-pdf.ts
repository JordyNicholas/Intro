import {
	cryptoRandomId,
	emptyProfile,
	type Profile,
	type Certification,
	type CertificationItem
} from '$lib/domain/profile';
import { pushOrJoinBullet } from '$lib/text/bullets';

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const LINK_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/gi;
const PHONE_RE =
	/(?:\+\d{1,3}[\s.-]*)?(?:\(?\d{2,3}\)?[\s./-]*)?(?:\d{4,5}[\s.-]?\d{4}|\d{3,4}[\s.-]?\d{3,4})/;

const MONTH =
	'(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)';
const MONTH_YEAR = `${MONTH}(?:\\s+de)?\\s+\\d{4}`;
const PRESENT = 'present|current|agora|atual|o momento|presente';
/** LinkedIn export date, including the "(4 years 3 months)" duration. */
const RANGE_RE = new RegExp(
	`^(${MONTH_YEAR}|\\d{4})\\s*[-–—]\\s*(${MONTH_YEAR}|\\d{4}|${PRESENT})(?:\\s*\\([^)]*\\))?\\s*$`,
	'i'
);
const DURATION_RE = /\(\s*\d+\s+(?:years?|months?|anos?|meses)\b/i;

// Standalone employment-group total, not the dated tenure of any individual role.
const GROUP_TENURE =
	/^(?:\d+\s+(?:years?|anos?)(?:\s+\d+\s+(?:months?|mês|meses))?|\d+\s+(?:months?|mês|meses))$/iu;

const EMPLOYMENT_TYPE =
	/^(?:full-time|part-time|contract|freelance|internship|self-employed|temporary|tempo integral|meio per[ií]odo|contrato|est[aá]gio|aut[oô]nomo|tempor[aá]rio)$/i;

type SectionKey =
	| 'contact'
	| 'skills'
	| 'languages'
	| 'certifications'
	| 'summary'
	| 'experience'
	| 'education'
	| 'other';

const HEADERS: Record<string, SectionKey> = {
	contact: 'contact',
	contato: 'contact',
	'top skills': 'skills',
	'principais competencias': 'skills',
	languages: 'languages',
	idiomas: 'languages',
	certifications: 'certifications',
	certificacoes: 'certifications',
	'licenses & certifications': 'certifications',
	'licencas e certificados': 'certifications',
	summary: 'summary',
	resumo: 'summary',
	about: 'summary',
	sobre: 'summary',
	experience: 'experience',
	experiencia: 'experience',
	education: 'education',
	formacao: 'education',
	'formacao academica': 'education',
	'honors-awards': 'other',
	'honors & awards': 'other',
	'honras e premios': 'other',
	projects: 'other',
	projetos: 'other',
	publications: 'other',
	publicacoes: 'other'
};

function fold(line: string): string {
	return line.replace(/:$/, '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function linesOf(text: string): string[] {
	return text
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((line) =>
			line
				.replace(/\t+/g, ' ')
				.replace(/\s{2,}/g, ' ')
				.trim()
		)
		.filter(
			(line) =>
				line.length > 0 &&
				!/^--\s*\d+\s+of\s+\d+\s*--$/i.test(line) &&
				!/^page\s+\d+\s+of\s+\d+$/i.test(line)
		);
}

function headerKey(line: string): SectionKey | null {
	return HEADERS[fold(line)] ?? null;
}

function isLanguageLine(line: string): boolean {
	return /\((?:native|bilingual|professional|elementary|limited|full|nativo|bil[ií]ngue|profissional|elementar|avan[cç]ado|intermedi[aá]rio)/i.test(
		line
	);
}

function looksLikeLocation(line: string): boolean {
	if (line.length < 3 || line.length > 90) return false;
	if (/[.!?]$/.test(line) || /^[-•*]/.test(line)) return false;
	if (!line.includes(',') || /https?:|@/.test(line)) return false;
	return line.split(/\s+/).length <= 10;
}

function cleanOrg(line: string | undefined): string | undefined {
	if (!line) return undefined;
	const trimmed = line
		.replace(
			/\s*[·•|]\s*(?:full-time|part-time|contract|freelance|internship|self-employed|temporary|tempo integral|meio per[ií]odo|contrato|est[aá]gio|aut[oô]nomo|tempor[aá]rio)\s*$/i,
			''
		)
		.trim();
	return trimmed || undefined;
}

/**
 * LinkedIn's Save to PDF uses a stable layout: Contact, Top Skills, a duration
 * after each role date. A general CV does not.
 */
export function looksLikeLinkedInPdf(text: string): boolean {
	const lines = linesOf(text);
	const hasDurationDate = lines.some((line) => RANGE_RE.test(line) && DURATION_RE.test(line));
	const hasExperience = lines.some((line) => headerKey(line) === 'experience');
	const hasContact = lines.some((line) => headerKey(line) === 'contact');
	const hasTopSkills = lines.some((line) => headerKey(line) === 'skills');
	if (hasDurationDate && hasExperience) return true;
	return hasContact && hasTopSkills && hasExperience;
}

function sectionLines(lines: string[], key: SectionKey, skip: Set<number> = new Set()): string[] {
	const out: string[] = [];
	let current: SectionKey | null = null;
	for (let i = 0; i < lines.length; i++) {
		if (skip.has(i)) continue;
		const line = lines[i]!;
		const header = headerKey(line);
		if (header) {
			current = header;
			continue;
		}
		if (current === key) out.push(line);
	}
	return out;
}

/**
 * LinkedIn puts the name block just before Summary, after sidebar sections
 * such as Languages. Those lines are identity, not part of the section above.
 */
function identityBeforeSummary(lines: string[]): {
	fullName?: string;
	headline?: string;
	location?: string;
	indexes: Set<number>;
} {
	const summaryAt = lines.findIndex((line) => {
		const key = headerKey(line);
		return key === 'summary' || key === 'experience';
	});
	if (summaryAt < 0) return { indexes: new Set() };

	const block: string[] = [];
	const indexes = new Set<number>();
	for (let i = summaryAt - 1; i >= 0; i--) {
		const line = lines[i]!;
		if (
			headerKey(line) ||
			isLanguageLine(line) ||
			EMAIL_RE.test(line) ||
			/linkedin\.com\/in\//i.test(line)
		) {
			break;
		}
		if (block.length > 0 && !line.includes(' ') && line.length < 30) break;
		block.unshift(line);
		indexes.add(i);
		if (block.length >= 4) break;
	}

	let location: string | undefined;
	if (block.length > 1 && looksLikeLocation(block[block.length - 1]!)) {
		location = block.pop();
	}
	const fullName = block[0];
	const headline = block.slice(1).join(' ').trim() || undefined;
	if (!fullName || fullName.length > 80 || EMAIL_RE.test(fullName)) {
		return { location, indexes };
	}
	return { fullName, headline, location, indexes };
}

function isRoleHeaderLine(line: string): boolean {
	if (line.length > 80 || /[.!?]$/.test(line) || /^[-•*]/.test(line)) return false;
	return line.split(/\s+/).length <= 8;
}

/** Company and title sit on the lines just before a LinkedIn date. Earlier lines are the previous role. */
function peelRoleHeader(buffer: string[]): {
	company?: string;
	title?: string;
	description: string[];
} {
	const lines = buffer.filter((line) => !EMPLOYMENT_TYPE.test(line));
	const title = lines.pop();
	// At the role header boundary, the group total sits between the company and title.
	// Discard only this marker; the role's dates still come from its own range.
	if (GROUP_TENURE.test(lines.at(-1) ?? '')) lines.pop();
	let company: string | undefined;
	if (lines.length && isRoleHeaderLine(lines[lines.length - 1]!)) {
		company = lines.pop();
	}
	return { company, title, description: lines };
}

function parseExperience(experienceLines: string[]): Profile['experience'] {
	const items: Profile['experience'] = [];
	let buffer: string[] = [];
	let current: Profile['experience'][number] | null = null;
	let lastCompany: string | undefined;
	let awaitingLocation = false;

	for (const line of experienceLines) {
		const range = line.match(RANGE_RE);
		if (range) {
			const peeled = peelRoleHeader(buffer);
			buffer = [];
			if (current) {
				for (const earlier of peeled.description) pushOrJoinBullet(current.bullets, earlier);
			}
			const company = cleanOrg(peeled.company) ?? lastCompany;
			if (company) lastCompany = company;
			current = {
				id: cryptoRandomId(),
				company,
				title: cleanOrg(peeled.title),
				start: range[1],
				end: range[2],
				bullets: [],
				location: undefined
			};
			items.push(current);
			awaitingLocation = true;
			continue;
		}

		if (awaitingLocation && current && looksLikeLocation(line)) {
			current.location = line;
			awaitingLocation = false;
			continue;
		}

		awaitingLocation = false;
		buffer.push(line);
	}

	if (current) {
		for (const line of buffer) pushOrJoinBullet(current.bullets, line);
	}

	return items.filter((item) => item.title || item.company || item.bullets.length);
}

function parseEducation(educationLines: string[]): Profile['education'] {
	const items: Profile['education'] = [];
	let pending: string[] = [];

	const flush = (start?: string, end?: string) => {
		if (!pending.length && !start) return;
		const school = pending.shift();
		const degree = pending.shift();
		items.push({
			id: cryptoRandomId(),
			school,
			degree,
			start,
			end,
			details: pending.filter(Boolean)
		});
		pending = [];
	};

	for (const line of educationLines) {
		const range = line.match(RANGE_RE);
		if (range) {
			flush(range[1], range[2]);
			continue;
		}
		pending.push(line);
	}
	flush();
	return items.filter((item) => item.school || item.degree);
}

function parseCertifications(lines: string[]): Certification[] {
	const out: Certification[] = [];
	let current: CertificationItem | undefined;
	const save = () => {
		if (!current) return;
		out.push(current.issuer || current.issued || current.expires ? current : current.name);
		current = undefined;
	};
	for (const line of lines) {
		// Some Save-to-PDF exports carry only titles in their rail. Never turn
		// the following title into an issuer without explicit source evidence.
		const issuer = line.match(
			/^(?:issuing (?:organi[sz]ation|body)|issuer|organiza[cç][aã]o emissora|emissor)\s*:\s*(.+)$/iu
		);
		const issued = line.match(
			/^(?:issued|emitid[oa](?: em)?|expedid[oa](?: em)?)\b\s*:?\s*(.+)$/iu
		);
		const expires = line.match(/^(?:expires?|expira(?: em)?|v[aá]lid[oa] at[eé])\b\s*:?\s*(.+)$/iu);
		if (issuer || issued || expires) {
			if (!current) continue;
			if (issuer) current.issuer = issuer[1].trim();
			if (issued) current.issued = issued[1].trim();
			if (expires) current.expires = expires[1].trim();
			continue;
		}
		if (
			RANGE_RE.test(line) ||
			/^(?:credential (?:id|url)|id da credencial|https?:\/\/)/iu.test(line)
		)
			continue;
		save();
		current = { id: cryptoRandomId(), name: line };
	}
	save();
	return out;
}

function extractPhone(text: string): string | undefined {
	const matches = text.match(new RegExp(PHONE_RE.source, 'g')) ?? [];
	const scored = matches
		.map((match) => ({ match, digits: match.replace(/\D/g, '').length }))
		.filter((item) => item.digits >= 10)
		.sort((a, b) => b.digits - a.digits);
	return scored[0]?.match;
}

function extractLinks(text: string): string[] {
	const found = text.match(LINK_RE) ?? [];
	return [
		...new Set(
			found.map((raw) => {
				const cleaned = raw.replace(/[.,;:)]+$/, '');
				return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
			})
		)
	];
}

/**
 * Parse a LinkedIn "Save to PDF" export. Returns null when the text is a general CV.
 */
export function parseLinkedInPdf(text: string, label: string): Profile | null {
	if (!looksLikeLinkedInPdf(text)) return null;
	const lines = linesOf(text);
	const identity = identityBeforeSummary(lines);
	const contact = sectionLines(lines, 'contact', identity.indexes).join('\n');
	const summary = sectionLines(lines, 'summary', identity.indexes).join(' ').trim();
	const experience = parseExperience(sectionLines(lines, 'experience', identity.indexes));
	const education = parseEducation(sectionLines(lines, 'education', identity.indexes));
	const skills = sectionLines(lines, 'skills', identity.indexes).filter((line) => line.length < 80);
	const languages = sectionLines(lines, 'languages', identity.indexes);
	const certifications = parseCertifications(
		sectionLines(lines, 'certifications', identity.indexes)
	);
	const email = text.match(EMAIL_RE)?.[0];
	const phone = extractPhone(contact || text);
	const links = extractLinks(text);
	const location =
		identity.location ?? sectionLines(lines, 'contact').find((line) => looksLikeLocation(line));

	const needsUserInput: string[] = [];
	if (!identity.fullName) needsUserInput.push('identity.fullName');
	if (!experience.length) needsUserInput.push('experience');
	if (!skills.length) needsUserInput.push('skills');

	return emptyProfile({
		identity: {
			fullName: identity.fullName,
			headline: identity.headline,
			email,
			phone,
			location
		},
		summary: summary || undefined,
		experience,
		education,
		skills,
		languages,
		links,
		certifications,
		rawSources: [
			{
				kind: 'pdf',
				label: `LinkedIn PDF · ${label}`,
				capturedAt: new Date().toISOString(),
				excerpt: text.slice(0, 400)
			}
		],
		needsUserInput
	});
}
