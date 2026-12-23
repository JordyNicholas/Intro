import * as v from 'valibot';
import {
	RoleDocumentOriginSchema,
	type ExperienceItem,
	type RoleDocumentOrigin
} from '$lib/domain/profile';
import type { CvLayout } from './cv-layout';
import type { CvRoleCandidate } from './cv-layout-roles';

async function sha256(bytes: BufferSource) {
	const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function documentRevision(bytes: ArrayBuffer) {
	return sha256(bytes);
}

function roleRevision(role: ExperienceItem, origin: Omit<RoleDocumentOrigin, 'roleRevision'>) {
	return sha256(
		new TextEncoder().encode(
			JSON.stringify([
				origin.reader,
				origin.kind,
				origin.documentRevision,
				origin.companyAndDates,
				origin.title,
				origin.bullets,
				role.id,
				role.company,
				role.title,
				role.start,
				role.end,
				role.location,
				role.bullets
			])
		)
	);
}

function consistentAnchors(origin: RoleDocumentOrigin, role: ExperienceItem) {
	const refs = [origin.companyAndDates, origin.title, ...origin.bullets];
	// This mapper supports one PDF page or the DOCX body. Do not attach a
	// page guess to DOCX, or multiple source lines to a repeated bullet value.
	const prefix = origin.kind === 'pdf' ? 'p1:l' : 'd:l';
	return (
		origin.bullets.length === role.bullets.length &&
		new Set(refs).size === refs.length &&
		refs.every((ref) => ref.startsWith(prefix)) &&
		refs.every(
			(ref, index) =>
				index === 0 ||
				Number(ref.slice(prefix.length)) > Number(refs[index - 1]!.slice(prefix.length))
		)
	);
}

function matchesDatedRole(role: ExperienceItem, candidate: CvRoleCandidate) {
	return (
		role.company === candidate.company &&
		role.title === candidate.title &&
		role.start === candidate.start &&
		role.end === candidate.end &&
		!role.location &&
		JSON.stringify(role.bullets) === JSON.stringify(candidate.bullets)
	);
}

/** Call only for the matching complete dated-role candidate. Source references
 * remain local metadata; the role fields, not this metadata, are evidence. */
export async function bindDatedRoleOrigin(
	role: ExperienceItem,
	candidate: CvRoleCandidate,
	kind: CvLayout['kind'],
	revision: string
): Promise<RoleDocumentOrigin | undefined> {
	if (!matchesDatedRole(role, candidate)) return;
	const origin = {
		reader: 'dated-role-layout-v1' as const,
		kind,
		documentRevision: revision,
		...candidate.source
	};
	const result = v.safeParse(RoleDocumentOriginSchema, {
		...origin,
		roleRevision: await roleRevision(role, origin)
	});
	return result.success && consistentAnchors(result.output, role) ? result.output : undefined;
}

/** Preserve a plausible legacy parse, attaching origins only on exact
 * one-to-one agreement with the complete structural read. */
export async function attachDatedRoleOrigins(
	roles: ExperienceItem[],
	candidates: CvRoleCandidate[],
	kind: CvLayout['kind'],
	revision: string
): Promise<ExperienceItem[]> {
	const key = ({ company, title, start, end, bullets }: Omit<ExperienceItem, 'id'>) =>
		JSON.stringify([company, title, start, end, bullets]);
	const candidateByKey = new Map<string, CvRoleCandidate | null>();
	for (const candidate of candidates) {
		const id = key(candidate);
		candidateByKey.set(id, candidateByKey.has(id) ? null : candidate);
	}
	const counts = new Map<string, number>();
	for (const role of roles) {
		const id = key(role);
		counts.set(id, (counts.get(id) ?? 0) + 1);
	}
	return Promise.all(
		roles.map(async (role) => {
			const id = key(role);
			const candidate = candidateByKey.get(id);
			if (!candidate || counts.get(id) !== 1) return role;
			const documentOrigin = await bindDatedRoleOrigin(role, candidate, kind, revision);
			return documentOrigin ? { ...role, documentOrigin } : role;
		})
	);
}

/** Changes to any role-owned value or identity invalidate the original anchors.
 * The same bytes and line reader identify the source, not an attestation of truth. */
export async function verifiedRoleOrigin(
	role: ExperienceItem
): Promise<RoleDocumentOrigin | undefined> {
	const result = v.safeParse(RoleDocumentOriginSchema, role.documentOrigin);
	if (!result.success || !consistentAnchors(result.output, role)) return;
	return result.output.roleRevision === (await roleRevision(role, result.output))
		? result.output
		: undefined;
}

export type EvidenceDocumentRef = Pick<
	RoleDocumentOrigin,
	'reader' | 'kind' | 'documentRevision'
> & {
	line: string;
};

export function evidenceDocumentRef(
	role: ExperienceItem,
	origin: RoleDocumentOrigin,
	field: string,
	subIndex?: number
): EvidenceDocumentRef | undefined {
	const line =
		field === 'title'
			? origin.title
			: field === 'company'
				? origin.companyAndDates
				: field === 'bullets' &&
					  subIndex !== undefined &&
					  role.bullets.filter((bullet) => bullet === role.bullets[subIndex]).length === 1
					? origin.bullets[subIndex]
					: undefined;
	if (!line) return;
	return {
		reader: origin.reader,
		kind: origin.kind,
		documentRevision: origin.documentRevision,
		line
	};
}
