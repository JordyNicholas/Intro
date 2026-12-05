import { certificationName, type Profile } from '$lib/domain/profile';

export type EvidenceSection =
	| 'headline'
	| 'summary'
	| 'experience'
	| 'leadership'
	| 'education'
	| 'skills'
	| 'languages'
	| 'certifications';

export type EvidenceRef = {
	section: EvidenceSection;
	itemIndex?: number;
	subIndex?: number;
	/** Literal title / degree from the profile item. */
	heading?: string;
	/** Literal company / school from the profile item. */
	subheading?: string;
	/** Canonical path, e.g. `experience[1].bullets[0]`. */
	path: string;
};

export type ProfileEvidenceSpan = {
	ref: EvidenceRef;
	/** Untrimmed profile field — quotes must be a literal substring of this. */
	text: string;
};

function pushSpan(spans: ProfileEvidenceSpan[], ref: EvidenceRef, text: string | undefined): void {
	if (!text || !text.trim()) return;
	spans.push({ ref, text });
}

function experienceSpans(
	section: 'experience' | 'leadership',
	items: Profile['experience'] | undefined
): ProfileEvidenceSpan[] {
	const spans: ProfileEvidenceSpan[] = [];
	for (const [itemIndex, item] of (items ?? []).entries()) {
		const heading = item.title?.trim() || undefined;
		const subheading = item.company?.trim() || undefined;
		pushSpan(
			spans,
			{ section, itemIndex, heading, subheading, path: `${section}[${itemIndex}].title` },
			item.title
		);
		pushSpan(
			spans,
			{ section, itemIndex, heading, subheading, path: `${section}[${itemIndex}].company` },
			item.company
		);
		for (const [subIndex, bullet] of item.bullets.entries()) {
			pushSpan(
				spans,
				{
					section,
					itemIndex,
					subIndex,
					heading,
					subheading,
					path: `${section}[${itemIndex}].bullets[${subIndex}]`
				},
				bullet
			);
		}
	}
	return spans;
}

/**
 * Profile-only evidence corpus for the fit map and future F1 anti-washing.
 * Excludes identity.email, identity.phone, fullName, location, links, and every
 * job-posting field. Headline is included as a span but does not by itself
 * satisfy {@link profileHasEvidence} (identity-only profiles stay empty).
 */
export function profileEvidenceSpans(profile: Profile | null | undefined): ProfileEvidenceSpan[] {
	if (!profile) return [];
	const spans: ProfileEvidenceSpan[] = [];
	pushSpan(spans, { section: 'headline', path: 'identity.headline' }, profile.identity.headline);
	pushSpan(spans, { section: 'summary', path: 'summary' }, profile.summary);
	spans.push(...experienceSpans('experience', profile.experience));
	spans.push(...experienceSpans('leadership', profile.leadership));
	for (const [itemIndex, item] of profile.education.entries()) {
		const heading = item.degree?.trim() || undefined;
		const subheading = item.school?.trim() || undefined;
		pushSpan(
			spans,
			{
				section: 'education',
				itemIndex,
				heading,
				subheading,
				path: `education[${itemIndex}].degree`
			},
			item.degree
		);
		pushSpan(
			spans,
			{
				section: 'education',
				itemIndex,
				heading,
				subheading,
				path: `education[${itemIndex}].school`
			},
			item.school
		);
		for (const [subIndex, detail] of item.details.entries()) {
			pushSpan(
				spans,
				{
					section: 'education',
					itemIndex,
					subIndex,
					heading,
					subheading,
					path: `education[${itemIndex}].details[${subIndex}]`
				},
				detail
			);
		}
	}
	for (const [itemIndex, skill] of profile.skills.entries()) {
		pushSpan(spans, { section: 'skills', itemIndex, path: `skills[${itemIndex}]` }, skill);
	}
	for (const [itemIndex, language] of profile.languages.entries()) {
		pushSpan(spans, { section: 'languages', itemIndex, path: `languages[${itemIndex}]` }, language);
	}
	for (const [itemIndex, cert] of (profile.certifications ?? []).entries()) {
		const path = `certifications[${itemIndex}]`;
		const ref = { section: 'certifications' as const, itemIndex };
		if (typeof cert === 'string') {
			pushSpan(spans, { ...ref, path }, cert);
		} else if (cert.name.trim()) {
			const owner = { ...ref, heading: cert.name, subheading: cert.issuer };
			pushSpan(spans, { ...owner, path: `${path}.name` }, cert.name);
			pushSpan(spans, { ...owner, path: `${path}.issuer` }, cert.issuer);
		}
	}
	return spans;
}

function itemHasText(value: string | undefined): boolean {
	return Boolean(value?.trim());
}

function experienceHasEvidence(
	items: readonly { title?: string; company?: string; bullets?: readonly string[] }[] | undefined
): boolean {
	if (!items?.length) return false;
	return items.some(
		(item) =>
			itemHasText(item.title) ||
			itemHasText(item.company) ||
			(item.bullets?.some((bullet) => itemHasText(bullet)) ?? false)
	);
}

function educationHasEvidence(
	items: readonly { school?: string; degree?: string; details?: readonly string[] }[] | undefined
): boolean {
	if (!items?.length) return false;
	return items.some(
		(item) =>
			itemHasText(item.school) ||
			itemHasText(item.degree) ||
			(item.details?.some((detail) => itemHasText(detail)) ?? false)
	);
}

/**
 * True when the profile has any non-identity evidence item.
 * Same predicate as the wizard `profile_empty` gate — headline / email / phone
 * alone do not count.
 */
export function profileHasEvidence(profile: Profile | null | undefined): boolean {
	if (!profile) return false;
	if (itemHasText(profile.summary)) return true;
	if (experienceHasEvidence(profile.experience)) return true;
	if (experienceHasEvidence(profile.leadership)) return true;
	if (educationHasEvidence(profile.education)) return true;
	if (profile.skills.some((item) => itemHasText(item))) return true;
	if (profile.languages.some((item) => itemHasText(item))) return true;
	if (profile.certifications?.some((item) => itemHasText(certificationName(item)))) return true;
	return false;
}
