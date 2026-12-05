import type { Certification, ExperienceItem, Profile, RawSource } from '$lib/domain/profile';
import { certificationName, emptyProfile } from '$lib/domain/profile';

function pickText(a?: string, b?: string): string | undefined {
	const left = a?.trim();
	const right = b?.trim();
	if (left && right) {
		// Prefer longer non-empty when merging complementary sources.
		return right.length > left.length ? right : left;
	}
	return left || right || undefined;
}

function mergeExperience(base: ExperienceItem[], incoming: ExperienceItem[]): ExperienceItem[] {
	const out = [...base];
	for (const item of incoming) {
		const key = `${(item.company ?? '').toLowerCase()}|${(item.title ?? '').toLowerCase()}`;
		const exists = out.some(
			(e) =>
				`${(e.company ?? '').toLowerCase()}|${(e.title ?? '').toLowerCase()}` === key && key !== '|'
		);
		if (!exists) out.push(item);
	}
	return out;
}

function mergeUnique(
	a: string[],
	b: string[],
	keyOf = (value: string) => value.toLowerCase()
): string[] {
	const seen = new Set(a.map(keyOf));
	const out = [...a];
	for (const item of b) {
		const key = keyOf(item);
		if (!seen.has(key)) {
			seen.add(key);
			out.push(item);
		}
	}
	return out;
}

/** Preserve reviewed records; an unlabelled import must not overwrite edited facts. */
function mergeCertifications(base: Certification[], incoming: Certification[]): Certification[] {
	const out = [...base];
	for (const cert of incoming) {
		const name = certificationName(cert).trim().toLowerCase();
		if (!name) continue;
		const sameName = out.findIndex((known) => {
			if (certificationName(known).trim().toLowerCase() !== name) return false;
			return (
				typeof cert === 'string' ||
				typeof known === 'string' ||
				!cert.issuer ||
				!known.issuer ||
				known.issuer.trim().toLowerCase() === cert.issuer.trim().toLowerCase()
			);
		});
		if (sameName === -1) out.push(cert);
		else if (typeof out[sameName] === 'string' && typeof cert !== 'string') out[sameName] = cert;
	}
	return out;
}

/**
 * Merge a newly ingested profile into an existing one so PDF + URL + paste
 * can complement each other instead of replacing.
 */
export function mergeProfiles(base: Profile | null, incoming: Profile): Profile {
	if (!base) return incoming;

	const identity = {
		fullName: pickText(base.identity.fullName, incoming.identity.fullName),
		email: pickText(base.identity.email, incoming.identity.email),
		phone: pickText(base.identity.phone, incoming.identity.phone),
		location: pickText(base.identity.location, incoming.identity.location),
		headline: pickText(base.identity.headline, incoming.identity.headline)
	};

	const rawSources: RawSource[] = [...base.rawSources];
	for (const src of incoming.rawSources) {
		const duplicate = rawSources.findIndex(
			(s) => s.kind === src.kind && s.label === src.label && s.excerpt === src.excerpt
		);
		if (duplicate === -1) rawSources.push(src);
		else if (src.cvSectionOrder?.length) {
			// Re-imports can add or update an outline beyond the retained excerpt.
			rawSources.splice(duplicate, 1);
			rawSources.push(src);
		}
	}

	return emptyProfile({
		id: base.id,
		identity,
		summary: pickText(base.summary, incoming.summary),
		experience: mergeExperience(base.experience, incoming.experience),
		leadership: mergeExperience(base.leadership ?? [], incoming.leadership ?? []),
		education: [
			...base.education,
			...incoming.education.filter((ed) => {
				const key = `${(ed.school ?? '').toLowerCase()}|${(ed.degree ?? '').toLowerCase()}`;
				return !base.education.some(
					(b) => `${(b.school ?? '').toLowerCase()}|${(b.degree ?? '').toLowerCase()}` === key
				);
			})
		],
		skills: mergeUnique(base.skills, incoming.skills),
		languages: mergeUnique(base.languages, incoming.languages),
		links: mergeUnique(base.links, incoming.links, (url) => url.trim()),
		certifications: mergeCertifications(base.certifications ?? [], incoming.certifications ?? []),
		entryDetails: base.entryDetails ?? incoming.entryDetails,
		rawSources,
		needsUserInput: mergeUnique(base.needsUserInput, incoming.needsUserInput)
	});
}

export function profileLooksReady(profile: Profile | null): boolean {
	if (!profile) return false;
	const name = profile.identity.fullName?.trim();
	const hasWork = profile.experience.length > 0 || profile.education.length > 0;
	return Boolean(name && hasWork);
}
