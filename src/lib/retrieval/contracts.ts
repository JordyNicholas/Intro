import type { Profile, RoleDocumentOrigin } from '$lib/domain/profile';
import {
	evidenceDocumentRef,
	verifiedRoleOrigin,
	type EvidenceDocumentRef
} from '$lib/profile/document-origin';
import { profileEvidenceSpans, type EvidenceRef } from '$lib/profile/evidence';

type Owner = {
	id: string;
	heading?: string;
	subheading?: string;
	start?: string;
	end?: string;
	issued?: string;
	expires?: string;
};

/** Internal comparison inputs, not approvals, storage records, or retrieval verdicts. */
export type RetrievalEvidence = {
	id: string;
	revision: string;
	source: {
		kind: 'profile';
		profileId: string;
		ref: EvidenceRef;
		/** Exact duplicate text in the same owning field can have several display paths. */
		duplicatePaths: string[];
		document?: EvidenceDocumentRef;
	};
	field: string;
	text: string;
	owner?: Owner;
};

export type RequirementPriority = 'required' | 'preferred' | 'context';
export type PostingQuote = {
	quote: string;
	start: number;
	end: number;
	priority: RequirementPriority;
};
export type AnchoredRequirement = {
	id: string;
	quote: string;
	priority: RequirementPriority;
	source: { kind: 'posting'; id: string; revision: string };
	/** UTF-16 half-open ranges in the exact source revision. */
	ranges: Array<{ start: number; end: number }>;
};

export async function contentFingerprint(kind: string, ...parts: unknown[]): Promise<string> {
	const bytes = new TextEncoder().encode(JSON.stringify([kind, ...parts]));
	const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
	return `${kind}:${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

function idCounts(rows: ReadonlyArray<{ id: string } | string>) {
	const counts = new Map<string, number>();
	for (const row of rows) {
		if (typeof row !== 'string') counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
	}
	return counts;
}

/**
 * Take only fields already in the candidate corpus. Raw imported sources, contact details,
 * other candidates, and unresolved review alternatives are not searchable evidence.
 */
export async function retrievalEvidence(
	profile: Profile,
	paths?: ReadonlySet<string>
): Promise<RetrievalEvidence[]> {
	const spans = profileEvidenceSpans(profile);
	const selected = paths ? spans.filter(({ ref }) => paths.has(ref.path)) : spans;
	const items = {
		experience: profile.experience,
		leadership: profile.leadership ?? [],
		education: profile.education,
		certifications: profile.certifications ?? []
	};
	const counts = {
		experience: idCounts(items.experience),
		leadership: idCounts(items.leadership),
		education: idCounts(items.education),
		certifications: idCounts(items.certifications)
	};
	// Resolve once per selected role, not once for every bullet.
	const origins = new Map<number, Promise<RoleDocumentOrigin | undefined>>();
	const candidates = await Promise.all(
		selected.map(async ({ ref, text }): Promise<RetrievalEvidence | null> => {
			const { section, itemIndex, subIndex, heading, subheading } = ref;
			let owner: Owner | undefined;
			if (itemIndex !== undefined && section in items) {
				const sectionKey = section as keyof typeof items;
				const row = items[sectionKey][itemIndex];
				if (row && typeof row !== 'string') {
					// Ambiguous legacy IDs must not tie unrelated evidence to the same role.
					if (!row.id.trim() || counts[sectionKey].get(row.id) !== 1) return null;
					owner = {
						id: row.id,
						heading,
						subheading,
						...('start' in row ? { start: row.start } : {}),
						...('end' in row ? { end: row.end } : {}),
						...('issued' in row ? { issued: row.issued } : {}),
						...('expires' in row ? { expires: row.expires } : {})
					};
				}
			}
			const field =
				subIndex !== undefined
					? section === 'education'
						? 'details'
						: 'bullets'
					: ref.path
							.split('.')
							.at(-1)!
							.replace(/\[\d+\]$/, '');
			// Singular owned fields retain their IDs when edited. Repeatable text has no
			// underlying row ID, so its literal value identifies it within the owning field.
			let document: EvidenceDocumentRef | undefined;
			if (section === 'experience' && itemIndex !== undefined && owner) {
				const role = profile.experience[itemIndex]!;
				if (!origins.has(itemIndex)) origins.set(itemIndex, verifiedRoleOrigin(role));
				const origin = await origins.get(itemIndex);
				if (origin) document = evidenceDocumentRef(role, origin, field, subIndex);
			}
			const contentKey =
				subIndex !== undefined || (!owner && itemIndex !== undefined) ? text : null;
			return {
				id: await contentFingerprint(
					'evidence-v1',
					profile.id,
					section,
					owner?.id ?? null,
					field,
					contentKey
				),
				revision: await contentFingerprint(
					'evidence-revision-v1',
					text,
					owner ?? null,
					...(document ? [document] : [])
				),
				source: {
					kind: 'profile',
					profileId: profile.id,
					ref,
					duplicatePaths: [],
					...(document ? { document } : {})
				},
				field,
				text,
				owner
			};
		})
	);
	const unique = new Map<string, RetrievalEvidence>();
	for (const item of candidates) {
		if (!item) continue;
		const prior = unique.get(item.id);
		if (prior) prior.source.duplicatePaths.push(item.source.ref.path);
		else unique.set(item.id, item);
	}
	return [...unique.values()];
}

/**
 * Verify caller-supplied classifications and quotes against a single posting revision.
 * This does not classify arbitrary text or turn a posting quote into candidate evidence.
 */
export async function anchorPostingRequirements(
	source: { id: string; text: string },
	inputs: readonly PostingQuote[]
): Promise<{ requirements: AnchoredRequirement[]; rejected: number[] }> {
	const rejected: number[] = [];
	const revision = await contentFingerprint('posting-revision-v1', source.text);
	const byQuote = new Map<string, AnchoredRequirement>();
	const classificationByRange = new Map<string, Set<RequirementPriority>>();
	for (const { quote, start, end, priority } of inputs) {
		if (source.text.slice(start, end) !== quote) continue;
		if (!['required', 'preferred', 'context'].includes(priority)) continue;
		const rangeKey = JSON.stringify([start, end]);
		const classes = classificationByRange.get(rangeKey) ?? new Set<RequirementPriority>();
		classes.add(priority);
		classificationByRange.set(rangeKey, classes);
	}
	for (const [index, input] of inputs.entries()) {
		const { start, end, quote, priority } = input;
		if (
			!source.id.trim() ||
			!Number.isInteger(start) ||
			!Number.isInteger(end) ||
			start < 0 ||
			end > source.text.length ||
			start >= end ||
			!quote.trim() ||
			!['required', 'preferred', 'context'].includes(priority) ||
			source.text.slice(start, end) !== quote ||
			classificationByRange.get(JSON.stringify([start, end]))?.size !== 1
		) {
			rejected.push(index);
			continue;
		}
		const identity = JSON.stringify([quote, priority]);
		const prior = byQuote.get(identity);
		if (prior) {
			if (!prior.ranges.some((range) => range.start === start && range.end === end)) {
				prior.ranges.push({ start, end });
			}
		} else {
			byQuote.set(identity, {
				id: await contentFingerprint('requirement-v1', source.id, quote, priority),
				quote,
				priority,
				source: { kind: 'posting', id: source.id, revision },
				ranges: [{ start, end }]
			});
		}
	}
	for (const item of byQuote.values())
		item.ranges.sort((a, b) => a.start - b.start || a.end - b.end);
	return { requirements: [...byQuote.values()], rejected };
}
