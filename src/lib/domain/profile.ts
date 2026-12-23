import * as v from 'valibot';

export const ProfileIdentitySchema = v.object({
	fullName: v.optional(v.string()),
	email: v.optional(v.string()),
	phone: v.optional(v.string()),
	location: v.optional(v.string()),
	headline: v.optional(v.string())
});

// Reader-local anchors contain no source text or filename. Bad/missing optional
// metadata must not make an otherwise usable legacy profile unreadable.
const DocumentLineSchema = v.pipe(v.string(), v.regex(/^(?:p[1-9]\d?:l|d:l)[1-9]\d{0,5}$/));
const DocumentDigestSchema = v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/));
export const RoleDocumentOriginSchema = v.object({
	reader: v.literal('dated-role-layout-v1'),
	kind: v.picklist(['pdf', 'docx']),
	documentRevision: DocumentDigestSchema,
	roleRevision: DocumentDigestSchema,
	companyAndDates: DocumentLineSchema,
	title: DocumentLineSchema,
	bullets: v.pipe(v.array(DocumentLineSchema), v.maxLength(512))
});
export type RoleDocumentOrigin = v.InferOutput<typeof RoleDocumentOriginSchema>;

export const ExperienceItemSchema = v.object({
	id: v.string(),
	company: v.optional(v.string()),
	title: v.optional(v.string()),
	start: v.optional(v.string()),
	end: v.optional(v.string()),
	location: v.optional(v.string()),
	bullets: v.array(v.string()),
	documentOrigin: v.fallback(v.optional(RoleDocumentOriginSchema), undefined)
});

export const EducationItemSchema = v.object({
	id: v.string(),
	school: v.optional(v.string()),
	degree: v.optional(v.string()),
	start: v.optional(v.string()),
	end: v.optional(v.string()),
	details: v.array(v.string())
});

export const CertificationItemSchema = v.object({
	id: v.string(),
	name: v.string(),
	issuer: v.optional(v.string()),
	issued: v.optional(v.string()),
	expires: v.optional(v.string())
});

export type CertificationItem = v.InferOutput<typeof CertificationItemSchema>;
export type Certification = string | CertificationItem;

export function certificationName(certification: Certification): string {
	return typeof certification === 'string' ? certification : certification.name;
}

export const PROFILE_REVIEW_SECTIONS = [
	'identity',
	'summary',
	'experience',
	'education',
	'skills',
	'languages',
	'certifications',
	'links'
] as const;
export type ProfileReviewSection = (typeof PROFILE_REVIEW_SECTIONS)[number];

export const RawSourceSchema = v.object({
	kind: v.picklist(['pdf', 'docx', 'url', 'paste']),
	label: v.string(),
	capturedAt: v.string(),
	excerpt: v.optional(v.string()),
	/** Headings observed in a user-supplied CV, for Profile Review only. */
	cvSectionOrder: v.optional(
		v.pipe(
			v.array(v.picklist(PROFILE_REVIEW_SECTIONS)),
			v.maxLength(PROFILE_REVIEW_SECTIONS.length)
		)
	)
});

const ProfileEntryDetailSchema = v.object({ key: v.string(), label: v.string() });
const ProfileEntryDetailsSchema = v.object({
	skills: v.optional(v.array(ProfileEntryDetailSchema)),
	languages: v.optional(v.array(ProfileEntryDetailSchema)),
	links: v.optional(v.array(ProfileEntryDetailSchema))
});

export type ProfileEntryDetail = v.InferOutput<typeof ProfileEntryDetailSchema>;
export type ProfileEntryKind = keyof v.InferOutput<typeof ProfileEntryDetailsSchema>;

export const ProfileSchema = v.object({
	id: v.string(),
	updatedAt: v.string(),
	identity: ProfileIdentitySchema,
	summary: v.optional(v.string()),
	experience: v.array(ExperienceItemSchema),
	/** Clubs, campus roles, positions of responsibility — never invented. */
	leadership: v.optional(v.array(ExperienceItemSchema)),
	education: v.array(EducationItemSchema),
	skills: v.array(v.string()),
	languages: v.array(v.string()),
	links: v.array(v.string()),
	/** Legacy/imported titles and structured records verified or edited by the user. */
	certifications: v.optional(v.array(v.union([v.string(), CertificationItemSchema]))),
	entryDetails: v.optional(ProfileEntryDetailsSchema),
	rawSources: v.array(RawSourceSchema),
	needsUserInput: v.array(v.string())
});

export type ProfileIdentity = v.InferOutput<typeof ProfileIdentitySchema>;
export type ExperienceItem = v.InferOutput<typeof ExperienceItemSchema>;
export type EducationItem = v.InferOutput<typeof EducationItemSchema>;
export type RawSource = v.InferOutput<typeof RawSourceSchema>;
export type Profile = v.InferOutput<typeof ProfileSchema>;

export const PROFILE_STORAGE_KEY = 'intro-profile-v1';

export function emptyProfile(partial?: Partial<Profile>): Profile {
	const now = new Date().toISOString();
	return {
		id: partial?.id ?? cryptoRandomId(),
		updatedAt: now,
		identity: partial?.identity ?? {},
		summary: partial?.summary,
		experience: partial?.experience ?? [],
		leadership: partial?.leadership ?? [],
		education: partial?.education ?? [],
		skills: partial?.skills ?? [],
		languages: partial?.languages ?? [],
		links: partial?.links ?? [],
		certifications: partial?.certifications ?? [],
		entryDetails: partial?.entryDetails,
		rawSources: partial?.rawSources ?? [],
		needsUserInput: partial?.needsUserInput ?? []
	};
}

export function cryptoRandomId(): string {
	if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
		return crypto.randomUUID();
	}
	return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
