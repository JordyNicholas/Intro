import { profileEntryLines } from '$lib/profile/entry-details';
import * as v from 'valibot';
import type { GenerationErrorCode } from '$lib/ai/generation-trace';
import type { Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';
import type { RequirementCoverage } from '$lib/job/requirement-coverage';
import { foldToken } from '$lib/text/fold';
import { langMismatch } from '$lib/text/language';

export type TailorClaimSpan = { start: number; end: number };

export type TailorClaim = {
	text: string;
	supported: boolean;
	sourceRef?: string;
	span?: TailorClaimSpan | null;
};

export type TailorSection = {
	id: string;
	title: string;
	content: string;
	claims: TailorClaim[];
	/** Origin of delivered letter text, not a claim citation. */
	paragraphOrigin?: 'provider' | 'deterministic';
};

export type GenerationWarningKind =
	'unsupported_claim' | 'schema_repaired' | 'truncated' | 'lang_mismatch';

export type GenerationWarning = {
	kind: GenerationWarningKind;
	sectionId?: string;
	message: string;
};

export type GenerationStatus = {
	source: 'llm' | 'fallback';
	code: GenerationErrorCode | null;
	warnings: GenerationWarning[];
	coverage?: RequirementCoverage[];
};

export type GenerationStageStep = 'tailor_cv' | 'tailor_letter' | 'revise';

export type GenerationStage = {
	step: GenerationStageStep;
	state: 'ok' | 'fallback' | 'error';
	errorCode?: GenerationErrorCode;
};

export type TailorCvLlmOutput = {
	headerLines: string[];
	sections: TailorSection[];
	experienceOrder?: unknown;
};

const SpanSchema = v.object({
	start: v.number(),
	end: v.number()
});

const TailorClaimSchema = v.object({
	text: v.pipe(v.string(), v.minLength(1)),
	supported: v.boolean(),
	sourceRef: v.optional(v.string()),
	span: v.optional(v.nullable(SpanSchema))
});

/** Accepts the new contract plus the pre-E-F2a `{ id, body }` alias. */
const TailorSectionLlmSchema = v.object({
	id: v.pipe(v.string(), v.minLength(1)),
	title: v.optional(v.string()),
	content: v.optional(v.string()),
	body: v.optional(v.string()),
	claims: v.optional(v.array(TailorClaimSchema))
});

export const TailorCvLlmSchema = v.object({
	headerLines: v.array(v.string()),
	experienceOrder: v.optional(v.unknown()),
	sections: v.array(TailorSectionLlmSchema)
});

export type HistoryEntry = {
	sourceRef: string;
	text: string;
	folded: string;
	/** Identity contact + links only — not headline, title, company, or school. */
	headerContact?: boolean;
	/** Experience / leadership title or company — letter same-entry uses these only. */
	kind?: 'title' | 'company';
};

function foldLower(s: string): string {
	return foldToken(s.toLowerCase());
}

function issueMessage(issues: v.BaseIssue<unknown>[]): string {
	return issues
		.map((issue) => issue.message)
		.filter(Boolean)
		.slice(0, 4)
		.join('; ');
}

function normalizeClaim(claim: v.InferOutput<typeof TailorClaimSchema>): TailorClaim {
	const out: TailorClaim = {
		text: claim.text.trim(),
		supported: claim.supported
	};
	if (claim.sourceRef?.trim()) out.sourceRef = claim.sourceRef.trim();
	if (claim.span === null) out.span = null;
	else if (claim.span) out.span = { start: claim.span.start, end: claim.span.end };
	return out;
}

function normalizeSection(section: v.InferOutput<typeof TailorSectionLlmSchema>): TailorSection {
	return {
		id: section.id.trim(),
		title: (section.title ?? '').trim(),
		content: (section.content ?? section.body ?? '').trim(),
		claims: (section.claims ?? []).map(normalizeClaim).filter((c) => c.text)
	};
}

export function parseTailorCvLlm(
	raw: unknown
): { ok: true; value: TailorCvLlmOutput } | { ok: false; message: string } {
	const parsed = v.safeParse(TailorCvLlmSchema, raw);
	if (!parsed.success) {
		return {
			ok: false,
			message: issueMessage(parsed.issues) || 'LLM output failed the tailor_cv schema.'
		};
	}
	return {
		ok: true,
		value: {
			headerLines: parsed.output.headerLines.map((line) => line.trim()).filter(Boolean),
			...(parsed.output.experienceOrder !== undefined
				? { experienceOrder: parsed.output.experienceOrder }
				: {}),
			sections: parsed.output.sections.map(normalizeSection).filter((s) => s.id)
		}
	};
}

function pushField(
	entries: HistoryEntry[],
	sourceRef: string,
	value: string | undefined,
	opts?: { headerContact?: boolean; kind?: 'title' | 'company' }
) {
	const text = (value ?? '').trim();
	if (!text) return;
	entries.push({
		sourceRef,
		text,
		folded: foldLower(text),
		headerContact: opts?.headerContact,
		kind: opts?.kind
	});
}

/** One field per entry (skill, bullet, title, company) — never a joined bag of tokens. */
export function candidateHistory(profile: Profile): HistoryEntry[] {
	const entries: HistoryEntry[] = [];
	const id = profile.identity;
	pushField(entries, 'identity', id.fullName, { headerContact: true });
	pushField(entries, 'identity', id.headline);
	pushField(entries, 'identity', id.location, { headerContact: true });
	pushField(entries, 'identity', id.email, { headerContact: true });
	pushField(entries, 'identity', id.phone, { headerContact: true });
	pushField(entries, 'summary', profile.summary);
	profile.experience.forEach((item, i) => {
		const ref = `experience[${i}]`;
		pushField(entries, ref, item.title, { kind: 'title' });
		pushField(entries, ref, item.company, { kind: 'company' });
		pushField(entries, ref, item.start);
		pushField(entries, ref, item.end);
		if (item.start?.trim() && item.end?.trim()) {
			pushField(entries, ref, `${item.start.trim()} – ${item.end.trim()}`);
		}
		pushField(entries, ref, item.location);
		for (const bullet of item.bullets) pushField(entries, ref, bullet);
	});
	(profile.leadership ?? []).forEach((item, i) => {
		const ref = `leadership[${i}]`;
		pushField(entries, ref, item.title, { kind: 'title' });
		pushField(entries, ref, item.company, { kind: 'company' });
		pushField(entries, ref, item.start);
		pushField(entries, ref, item.end);
		if (item.start?.trim() && item.end?.trim()) {
			pushField(entries, ref, `${item.start.trim()} – ${item.end.trim()}`);
		}
		pushField(entries, ref, item.location);
		for (const bullet of item.bullets) pushField(entries, ref, bullet);
	});
	profile.education.forEach((item, i) => {
		const ref = `education[${i}]`;
		pushField(entries, ref, item.school);
		pushField(entries, ref, item.degree);
		pushField(entries, ref, item.start);
		pushField(entries, ref, item.end);
		if (item.start?.trim() && item.end?.trim()) {
			pushField(entries, ref, `${item.start.trim()} – ${item.end.trim()}`);
		}
		for (const detail of item.details) pushField(entries, ref, detail);
	});
	for (const kind of ['skills', 'languages', 'links'] as const) {
		const en = profileEntryLines(profile, kind, 'en');
		const pt = profileEntryLines(profile, kind, 'pt');
		profile[kind].forEach((value, i) => {
			for (const evidence of new Set([value, en[i], pt[i]])) {
				pushField(entries, `${kind}[${i}]`, evidence, { headerContact: kind === 'links' });
			}
		});
	}
	(profile.certifications ?? []).forEach((cert, i) => {
		const path = `certifications[${i}]`;
		if (typeof cert === 'string') pushField(entries, path, cert);
		else if (cert.name.trim()) {
			pushField(entries, `${path}.name`, cert.name);
			pushField(entries, `${path}.issuer`, cert.issuer);
			pushField(entries, `${path}.issued`, cert.issued);
			pushField(entries, `${path}.expires`, cert.expires);
		}
	});
	return entries;
}

/**
 * Whole tokens — 'SQL' must not match 'PostgreSQL', 'Java' must not match 'JavaScript'.
 * Keep '-', '&', '.', '+', '#' so C-level, R&D, go-to-market, Node.js, C++ stay one token.
 * P&D (PT pesquisa e desenvolvimento) folds onto R&D so a sibling acronym still supports.
 */
export function historyTokens(text: string): string[] {
	return foldLower(text)
		.replace(/[^a-z0-9+#.&-]+/g, ' ')
		.split(/\s+/)
		.map((token) => token.replace(/^[.#-]+|[.#-]+$/g, ''))
		.filter((token) => token.length >= 2 || token === 'c' || token === 'r')
		.map((token) => (token === 'p&d' ? 'r&d' : token));
}

/**
 * One-token claims that collide with ordinary English/PT prose. Only a skills[]
 * entry may support them — "Walked each node of the graph" must not license Node.
 */
const SKILL_SCOPED_TOKENS = new Set(['c', 'r', 'go', 'node']);

function scopedHistory(claimTokens: readonly string[], history: HistoryEntry[]): HistoryEntry[] {
	if (claimTokens.length === 1 && SKILL_SCOPED_TOKENS.has(claimTokens[0] ?? '')) {
		return history.filter((entry) => entry.sourceRef.startsWith('skills'));
	}
	return history;
}

/** Glue around a real history phrase — not facts, years, or metrics. */
export const WRAP_STOPWORDS = new Set(
	'a an the and or of in on at to for from by with as into over via per across within than also plus both all using through during after before between about including since until while under without'.split(
		' '
	)
);

function hasConsecutiveTokens(haystack: readonly string[], needles: readonly string[]): boolean {
	if (!needles.length || needles.length > haystack.length) return false;
	for (let i = 0; i <= haystack.length - needles.length; i++) {
		if (needles.every((token, offset) => haystack[i + offset] === token)) return true;
	}
	return false;
}

function tokensBySourceRef(history: HistoryEntry[]): Map<string, Set<string>> {
	const map = new Map<string, Set<string>>();
	for (const entry of history) {
		let tokens = map.get(entry.sourceRef);
		if (!tokens) {
			tokens = new Set();
			map.set(entry.sourceRef, tokens);
		}
		for (const token of historyTokens(entry.text)) tokens.add(token);
	}
	return map;
}

/** Extra wrap words must be same-entry history tokens or glue; digits must be in that entry. */
const ORG_SUFFIXES = new Set('inc ltd llc lda gmbh plc corp sa'.split(' '));
const MEASURE_WORDS = new Set('percent percentage por cento pct'.split(' '));

function wrapExtrasGrounded(claimTokens: readonly string[], licensed: Set<string>): boolean {
	for (const token of claimTokens) {
		if (licensed.has(token)) continue;
		if (/\d/.test(token)) return false;
		if (WRAP_STOPWORDS.has(token) || ORG_SUFFIXES.has(token) || MEASURE_WORDS.has(token)) {
			continue;
		}
		return false;
	}
	return true;
}

function supportAtomic(
	text: string,
	history: HistoryEntry[],
	allowShortWrap = false
): HistoryEntry | undefined {
	const claimTokens = historyTokens(text);
	if (!claimTokens.length) return undefined;
	const scoped = scopedHistory(claimTokens, history);

	const contained = scoped.find((entry) =>
		hasConsecutiveTokens(historyTokens(entry.text), claimTokens)
	);
	if (contained) return contained;

	// Wrap extra wording only around a 2+ word history field in the same span.
	// Leftovers and numbers must come from that same sourceRef, or be glue
	// (stopwords / org suffixes / measure words). Meaning-changing verbs are
	// not glue — they count only when they appear on the matched entry.
	if (!allowShortWrap && claimTokens.join('').length < 24) return undefined;
	const licensedByRef = tokensBySourceRef(scoped);
	return scoped.find((entry) => {
		const histTokens = historyTokens(entry.text);
		if (histTokens.length < 2) return false;
		if (!hasConsecutiveTokens(claimTokens, histTokens)) return false;
		return wrapExtrasGrounded(claimTokens, licensedByRef.get(entry.sourceRef) ?? new Set());
	});
}

function tokensEqual(left: readonly string[], right: readonly string[]): boolean {
	return left.length === right.length && left.every((token, i) => token === right[i]);
}

/**
 * A middot part is a restatement of one whole field (title, org, school,
 * date range, location) — not a consecutive fragment of a longer title.
 * Org-suffix wrap around that field is still allowed (Example University, Inc.).
 */
function supportCompositePart(text: string, history: HistoryEntry[]): HistoryEntry | undefined {
	const claimTokens = historyTokens(text);
	if (!claimTokens.length) return undefined;

	const exact = history.find((entry) => tokensEqual(historyTokens(entry.text), claimTokens));
	if (exact) return exact;

	const licensedByRef = tokensBySourceRef(history);
	return history.find((entry) => {
		const histTokens = historyTokens(entry.text);
		if (histTokens.length < 2) return false;
		if (!hasConsecutiveTokens(claimTokens, histTokens)) return false;
		return wrapExtrasGrounded(claimTokens, licensedByRef.get(entry.sourceRef) ?? new Set());
	});
}

/** Title · company · school lines split on middot. */
function middotParts(text: string): string[] {
	if (!text.includes('·')) return [];
	return text
		.split('·')
		.map((part) => part.trim())
		.filter(Boolean);
}

/**
 * Title · org · school · date · location: every part must match the same
 * history entry (same sourceRef). Cross-entry composites are unsupported.
 * The returned sourceRef is that single entry.
 */
export function historySupports(text: string, history: HistoryEntry[]): HistoryEntry | undefined {
	const parts = middotParts(text);
	if (parts.length >= 2) {
		const seen = new Set<string>();
		for (const entry of history) {
			if (seen.has(entry.sourceRef)) continue;
			seen.add(entry.sourceRef);
			const subset = history.filter((item) => item.sourceRef === entry.sourceRef);
			if (parts.every((part) => supportCompositePart(part, subset))) return entry;
		}
		return undefined;
	}
	return supportAtomic(text, history);
}

export const HEADER_SECTION_ID = 'header';

const HEADER_NAME_PLACEHOLDERS = new Set(['candidate', 'candidato']);

function isHeaderNamePlaceholder(text: string): boolean {
	const tokens = historyTokens(text);
	return tokens.length === 1 && HEADER_NAME_PLACEHOLDERS.has(tokens[0] ?? '');
}

function headerContactParts(text: string): string[] {
	if (!/[·•]/.test(text)) return [];
	return text
		.split(/[·•]/)
		.map((part) => part.trim())
		.filter(Boolean);
}

function placeholderEntry(text: string): HistoryEntry {
	return { sourceRef: 'identity', text: text.trim(), folded: foldLower(text) };
}

function contactHistory(history: HistoryEntry[]): HistoryEntry[] {
	return history.filter((entry) => entry.headerContact);
}

function supportHeaderContactPart(part: string, history: HistoryEntry[]): HistoryEntry | undefined {
	if (isHeaderNamePlaceholder(part)) return placeholderEntry(part);
	const contact = contactHistory(history);
	return supportCompositePart(part, contact) ?? supportAtomic(part, contact, true);
}

/**
 * Header lines may join contact fields (email · LinkedIn · name/Candidate)
 * across sourceRefs. Role / company / school parts still use the #104
 * same-entry rule — they are not matched independently against all history.
 */
export function historySupportsHeader(
	text: string,
	history: HistoryEntry[]
): HistoryEntry | undefined {
	if (isHeaderNamePlaceholder(text)) return placeholderEntry(text);
	const parts = headerContactParts(text);
	if (parts.length < 2) return historySupports(text, history);

	const factParts: string[] = [];
	let contactMatch: HistoryEntry | undefined;
	for (const part of parts) {
		const contact = supportHeaderContactPart(part, history);
		if (contact) {
			contactMatch ??= contact;
			continue;
		}
		factParts.push(part);
	}

	if (!factParts.length) return contactMatch;

	const factMatch = historySupports(factParts.join(' · '), history);
	return factMatch;
}

function splitSkillTokens(content: string): string[] {
	return content
		.split(/[\n,•|/]+/)
		.map((part) => part.replace(/^[-*]\s+/, '').trim())
		.filter((part) => (part.length >= 2 || /^[CR]$/i.test(part)) && part.length <= 80);
}

function extractContentClaims(section: TailorSection): TailorClaim[] {
	if (section.claims.length) return section.claims.map((c) => ({ ...c }));
	if (section.id === 'skills' || section.id === 'languages') {
		return splitSkillTokens(section.content).map((text) => ({ text, supported: true }));
	}
	return section.content
		.split('\n')
		.map((line) => line.replace(/^[-*•]\s+/, '').trim())
		.filter((line) => line.length >= 8)
		.map((text) => ({ text, supported: true }));
}

function jdTerms(jobSpec: JobSpec | null | undefined): string[] {
	if (!jobSpec) return [];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const term of [...jobSpec.mustHave, ...jobSpec.keywords]) {
		const t = term.trim();
		const key = foldLower(t);
		if (t.length < 4 || seen.has(key)) continue;
		seen.add(key);
		out.push(t);
	}
	return out;
}

export function contentHasTerm(content: string, term: string): boolean {
	return hasConsecutiveTokens(historyTokens(content), historyTokens(term));
}

/**
 * Re-evaluate claims against candidate history. JD vocabulary never counts as support.
 * After a repair, spans are cleared so the UI can fall back to the per-section list.
 */
export function auditTailorSections(input: {
	sections: TailorSection[];
	profile: Profile;
	jobSpec?: JobSpec | null;
	repaired?: boolean;
}): { sections: TailorSection[]; warnings: GenerationWarning[] } {
	const history = candidateHistory(input.profile);
	const terms = jdTerms(input.jobSpec);
	const warnings: GenerationWarning[] = [];
	const sections = input.sections.map((section) => {
		const seen = new Set<string>();
		const claims: TailorClaim[] = [];
		const push = (claim: TailorClaim) => {
			const key = foldLower(claim.text);
			if (!key || seen.has(key)) return;
			seen.add(key);
			const match =
				section.id === HEADER_SECTION_ID
					? historySupportsHeader(claim.text, history)
					: historySupports(claim.text, history);
			const jdLeak = terms.some(
				(term) => contentHasTerm(claim.text, term) && !historySupports(term, history)
			);
			const supported = Boolean(match) && !jdLeak;
			const next: TailorClaim = {
				text: claim.text,
				supported,
				span: input.repaired ? null : (claim.span ?? undefined)
			};
			if (supported && match) next.sourceRef = match.sourceRef;
			claims.push(next);
			if (!supported) {
				warnings.push({
					kind: 'unsupported_claim',
					sectionId: section.id,
					message: `Claim is not in the candidate history: ${claim.text}`
				});
			}
		};

		for (const claim of extractContentClaims(section)) push(claim);

		for (const term of terms) {
			if (!contentHasTerm(section.content, term)) continue;
			if (historySupports(term, history)) continue;
			push({ text: term, supported: false });
		}

		return {
			id: section.id,
			title: section.title,
			content: section.content,
			claims
		};
	});
	return { sections, warnings };
}

export function splitContentUnits(content: string): { units: string[]; joiner: string } {
	if (content.includes('\n')) return { units: content.split('\n'), joiner: '\n' };
	const units = content.split(/(?<=[.!?])\s+/);
	if (units.length > 1) return { units, joiner: ' ' };
	return { units: [content], joiner: '' };
}

function stripListPrefix(unit: string): { prefix: string; body: string } {
	const match = unit.match(/^([ \t]*[-*•]\s+)/);
	if (!match) return { prefix: '', body: unit };
	return { prefix: match[1]!, body: unit.slice(match[1]!.length) };
}

function roleBlocks(units: string[]) {
	const blocks: { heading: string; firstBullet: number; bullets: string[][] }[] = [];
	let start = 0;
	for (const [end, unit] of [...units, ''].entries()) {
		if (unit.trim()) continue;
		const block = units.slice(start, end).map(stripListPrefix);
		const firstBullet = block.findIndex(({ prefix }) => prefix);
		const headingEnd = firstBullet === -1 ? block.length : firstBullet;
		const bullets = block.slice(headingEnd);
		if (headingEnd > 0 && bullets.every(({ prefix }) => prefix)) {
			blocks.push({
				heading: block
					.slice(0, headingEnd)
					.map(({ body }) => historyTokens(body).join(' '))
					.join('\n'),
				firstBullet: start + headingEnd,
				bullets: bullets.map(({ body }) => historyTokens(body))
			});
		}
		start = end + 1;
	}
	return blocks;
}

/** Compare complete role headings and recognizable bullets from the deterministic draft. */
function wrongRoleBulletIndices(units: string[], draft: string): Set<number> {
	const sourceBlocks = roleBlocks(draft.split('\n'));
	const draftBullets = sourceBlocks.flatMap(({ bullets }) => bullets);
	const misplaced = new Set<number>();
	for (const { heading, firstBullet, bullets } of roleBlocks(units)) {
		const matchingRoles = sourceBlocks.filter((block) => block.heading === heading);
		if (!matchingRoles.length) continue;
		const local = matchingRoles.flatMap(({ bullets }) => bullets);
		for (const [offset, bullet] of bullets.entries()) {
			if (
				draftBullets.some((source) => hasConsecutiveTokens(source, bullet)) &&
				!local.some((source) => hasConsecutiveTokens(source, bullet))
			) {
				misplaced.add(firstBullet + offset);
			}
		}
	}
	return misplaced;
}

/** Sentence, then semicolon, then coordinating clauses — keep grounded rest of a long line. */
function splitDeliveredClauses(body: string): string[] {
	const trimmed = body.trim();
	if (!trimmed) return [];
	const sentences = trimmed.split(/(?<=[.!?])\s+/);
	if (sentences.length > 1) return sentences.filter((part) => part.trim());
	const semi = trimmed.split(/(?<=;)\s+/);
	if (semi.length > 1) return semi.filter((part) => part.trim());
	const clauses = trimmed.split(/\s+(?:and|e|but|mas)\s+/i);
	if (clauses.length > 1) return clauses.filter((part) => part.trim());
	return [trimmed];
}

function licensedDigitTokens(history: HistoryEntry[]): Set<string> {
	const out = new Set<string>();
	for (const entry of history) {
		for (const token of historyTokens(entry.text)) {
			if (/\d/.test(token)) out.add(token);
		}
	}
	return out;
}

function clauseHasUngroundedDigits(text: string, licensed: Set<string>): boolean {
	return historyTokens(text).some((token) => /\d/.test(token) && !licensed.has(token));
}

function clauseMatchesUnsupportedClaim(text: string, unsupported: TailorClaim[]): boolean {
	const folded = foldLower(text);
	if (!folded) return false;
	return unsupported.some((claim) => foldLower(claim.text) === folded);
}

function unitIsUnsafe(
	unit: string,
	terms: string[],
	history: HistoryEntry[],
	unsupported: TailorClaim[],
	licensedDigits: Set<string>,
	dropUnsupportedClaims: boolean
): boolean {
	const trimmed = unit.trim();
	if (!trimmed) return false;
	if (terms.some((term) => contentHasTerm(trimmed, term) && !historySupports(term, history))) {
		return true;
	}
	if (!dropUnsupportedClaims) return false;
	if (clauseMatchesUnsupportedClaim(trimmed, unsupported)) return true;
	return clauseHasUngroundedDigits(trimmed, licensedDigits);
}

function claimsFromUnsafeUnit(
	unit: string,
	terms: string[],
	history: HistoryEntry[],
	unsupported: TailorClaim[]
): TailorClaim[] {
	const trimmed = unit.trim();
	const folded = foldLower(trimmed);
	const out: TailorClaim[] = [];
	for (const claim of unsupported) {
		const claimFolded = foldLower(claim.text);
		if (folded.includes(claimFolded) || claimFolded.includes(folded)) {
			out.push({ ...claim, supported: false, span: null });
		}
	}
	for (const term of terms) {
		if (!contentHasTerm(trimmed, term) || historySupports(term, history)) continue;
		out.push({ text: term, supported: false, span: null });
	}
	return out;
}

function dedupeWarnings(warnings: GenerationWarning[]): GenerationWarning[] {
	const seen = new Set<string>();
	const out: GenerationWarning[] = [];
	for (const warning of warnings) {
		const key = `${warning.kind}|${warning.sectionId ?? ''}|${foldLower(warning.message)}`;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(warning);
	}
	return out;
}

/**
 * Strip unsupported lines from delivered sections. Restore the original
 * draft if a section is emptied or a role section loses all its bullets.
 */
export function neutralizeDeliveredSections(input: {
	sections: TailorSection[];
	profile: Profile;
	jobSpec?: JobSpec | null;
	repaired?: boolean;
	draftById?: Map<string, string>;
	/** Vacancy title/company/location — letters must name these. */
	allowTerms?: readonly string[];
	/** Drop unsupported claims from delivered CV lines. Off for letter prose. */
	dropUnsupportedShortLines?: boolean;
}): { sections: TailorSection[]; warnings: GenerationWarning[]; revertedIds: Set<string> } {
	const audited = auditTailorSections(input);
	const history = candidateHistory(input.profile);
	const allowed = new Set((input.allowTerms ?? []).map((term) => foldLower(term)));
	const terms = jdTerms(input.jobSpec).filter((term) => !allowed.has(foldLower(term)));
	const dropUnsupportedClaims = input.dropUnsupportedShortLines !== false;
	const licensedDigits = licensedDigitTokens(history);
	const revertedIds = new Set<string>();
	const strippedBySection = new Map<string, TailorClaim[]>();
	const attributionWarnings: GenerationWarning[] = [];

	const nextSections = audited.sections.map((section) => {
		const unsupported = section.claims.filter((claim) => !claim.supported);
		const { units, joiner } = splitContentUnits(section.content);
		const draft = input.draftById?.get(section.id);
		const isRoleSection = section.id === 'experience' || section.id === 'leadership';
		const misplaced = isRoleSection && draft ? wrongRoleBulletIndices(units, draft) : undefined;
		const kept: string[] = [];
		const stripped: TailorClaim[] = [];
		let removedBullet = false;
		for (const [index, unit] of units.entries()) {
			const { prefix, body } = stripListPrefix(unit);
			if (misplaced?.has(index)) {
				removedBullet = true;
				attributionWarnings.push({
					kind: 'unsupported_claim',
					sectionId: section.id,
					message: `Accomplishment belongs to a different role: ${body}`
				});
				continue;
			}
			if (!unitIsUnsafe(body, terms, history, unsupported, licensedDigits, dropUnsupportedClaims)) {
				kept.push(unit);
				continue;
			}
			const clauses = splitDeliveredClauses(body);
			const keptClauses: string[] = [];
			for (const clause of clauses) {
				if (
					unitIsUnsafe(clause, terms, history, unsupported, licensedDigits, dropUnsupportedClaims)
				) {
					stripped.push(...claimsFromUnsafeUnit(clause, terms, history, unsupported));
					continue;
				}
				keptClauses.push(clause);
			}
			if (!keptClauses.length) {
				stripped.push(...claimsFromUnsafeUnit(body, terms, history, unsupported));
				removedBullet ||= Boolean(prefix);
				continue;
			}
			kept.push(`${prefix}${keptClauses.join(' ')}`);
		}
		let content = kept
			.join(joiner)
			.replace(/[ \t]+\n/g, '\n')
			.trim();
		const lostRoleBullets =
			removedBullet &&
			isRoleSection &&
			!kept.some((unit) => stripListPrefix(unit).prefix) &&
			draft?.split('\n').some((unit) => stripListPrefix(unit).prefix);
		if (draft && (!content || lostRoleBullets)) {
			revertedIds.add(section.id);
			content = draft;
		}
		if (stripped.length) strippedBySection.set(section.id, stripped);
		return { id: section.id, title: section.title, content, claims: [] as TailorClaim[] };
	});

	const reaudited = auditTailorSections({
		sections: nextSections,
		profile: input.profile,
		jobSpec: input.jobSpec,
		repaired: input.repaired
	});
	const sections = reaudited.sections.map((section) =>
		appendUnsupportedClaims(section, strippedBySection.get(section.id))
	);
	return {
		sections,
		warnings: dedupeWarnings([
			...audited.warnings.filter((warning) => warning.kind === 'unsupported_claim'),
			...attributionWarnings,
			...reaudited.warnings
		]),
		revertedIds
	};
}

export function languageMismatchWarning(
	text: string,
	lang: 'en' | 'pt'
): GenerationWarning | undefined {
	if (!langMismatch(text, lang)) return undefined;
	return {
		kind: 'lang_mismatch',
		message: `Output language does not match the requested language (${lang}).`
	};
}

export function sectionsTextBlob(sections: readonly TailorSection[]): string {
	return sections.map((section) => `${section.title}\n${section.content}`).join('\n\n');
}

/**
 * Carry unsupported LLM claims/warnings after grounding reverts a section to the draft.
 * Invented years, metrics, and orgs must not disappear silently.
 */
export function unsupportedFromRevertedLlm(
	llmAudit: { sections: TailorSection[]; warnings: GenerationWarning[] },
	revertedSectionIds: Iterable<string>
): { claimsBySection: Map<string, TailorClaim[]>; warnings: GenerationWarning[] } {
	const reverted = new Set(revertedSectionIds);
	const claimsBySection = new Map<string, TailorClaim[]>();
	for (const section of llmAudit.sections) {
		if (!reverted.has(section.id)) continue;
		const unsupported = section.claims.filter((claim) => !claim.supported);
		if (unsupported.length) claimsBySection.set(section.id, unsupported);
	}
	return {
		claimsBySection,
		warnings: llmAudit.warnings.filter(
			(warning) =>
				warning.kind === 'unsupported_claim' &&
				(!warning.sectionId || reverted.has(warning.sectionId))
		)
	};
}

export function appendUnsupportedClaims(
	section: TailorSection,
	extra: TailorClaim[] | undefined
): TailorSection {
	if (!extra?.length) return section;
	const seen = new Set(section.claims.map((claim) => foldLower(claim.text)));
	const claims = [...section.claims];
	for (const claim of extra) {
		const key = foldLower(claim.text);
		if (seen.has(key)) continue;
		seen.add(key);
		claims.push(claim);
	}
	return { ...section, claims };
}

/** Header lines as a section so the claim audit can see them. */
export function sectionFromHeaderLines(lines: readonly string[]): TailorSection {
	const claims = lines
		.map((line) => line.trim())
		.filter(Boolean)
		.map((text) => ({ text, supported: true as const }));
	return {
		id: HEADER_SECTION_ID,
		title: 'Header',
		content: claims.map((claim) => claim.text).join('\n'),
		claims
	};
}

/**
 * Audit header lines against candidate history. JobSpec vocabulary never
 * counts as support — same rule as body sections.
 */
export function auditHeaderLines(input: {
	headerLines: readonly string[];
	profile: Profile;
	jobSpec?: JobSpec | null;
	repaired?: boolean;
}): { section: TailorSection; warnings: GenerationWarning[]; supported: boolean } {
	const audited = auditTailorSections({
		sections: [sectionFromHeaderLines(input.headerLines)],
		profile: input.profile,
		jobSpec: input.jobSpec,
		repaired: input.repaired
	});
	const section = audited.sections[0] ?? sectionFromHeaderLines(input.headerLines);
	return {
		section,
		warnings: audited.warnings,
		supported: section.claims.length > 0 && section.claims.every((claim) => claim.supported)
	};
}

export function sectionsFromDraft(
	draft: { id: string; heading: string; body: string }[]
): TailorSection[] {
	return draft.map((section) => ({
		id: section.id,
		title: section.heading,
		content: section.body,
		claims: []
	}));
}

export function tailorStatus(input: {
	source: 'llm' | 'fallback';
	code?: GenerationErrorCode | null;
	warnings?: GenerationWarning[];
	coverage?: RequirementCoverage[];
}): GenerationStatus {
	return {
		source: input.source,
		code: input.code ?? null,
		warnings: input.warnings ?? [],
		...(input.coverage && input.coverage.length ? { coverage: input.coverage } : {})
	};
}

export function tailorCvStage(
	state: GenerationStage['state'],
	errorCode?: GenerationErrorCode
): GenerationStage[] {
	return errorCode ? [{ step: 'tailor_cv', state, errorCode }] : [{ step: 'tailor_cv', state }];
}

export function tailorLetterStage(
	state: GenerationStage['state'],
	errorCode?: GenerationErrorCode
): GenerationStage[] {
	return errorCode
		? [{ step: 'tailor_letter', state, errorCode }]
		: [{ step: 'tailor_letter', state }];
}
