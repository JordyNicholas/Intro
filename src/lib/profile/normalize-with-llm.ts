import type { AiConnection, LlmProvider } from '$lib/domain/ai-connection';
import type { Profile } from '$lib/domain/profile';
import { cryptoRandomId, emptyProfile } from '$lib/domain/profile';
import { buildPrompt } from '$lib/ai/prompts';
import { resolveProvider } from '$lib/ai/registry';

function grounded(text: string | undefined, corpus: string): string | undefined {
	const t = text?.trim();
	if (!t) return undefined;
	const hay = corpus.toLowerCase();
	if (hay.includes(t.toLowerCase())) return t;
	// Allow slight reordering: every token of length ≥4 must appear in the source.
	const tokens = t
		.toLowerCase()
		.split(/[^a-z0-9+#.]+/i)
		.filter((w) => w.length >= 4);
	if (tokens.length === 0) return undefined;
	if (tokens.every((w) => hay.includes(w))) return t;
	return undefined;
}

function asStringArray(value: unknown, corpus: string): string[] {
	if (!Array.isArray(value)) return [];
	const out: string[] = [];
	for (const item of value) {
		if (typeof item !== 'string') continue;
		const g = grounded(item, corpus);
		if (g) out.push(g);
	}
	return out;
}

/**
 * Optional LLM normalize after heuristic structure.
 * Only keeps claims grounded in the source text; falls back to heuristic on failure.
 */
export async function normalizeProfileWithLlm(
	heuristic: Profile,
	options: {
		sourceText: string;
		provider: LlmProvider;
		lang?: 'en' | 'pt';
	}
): Promise<{ profile: Profile; via: 'llm' | 'deterministic' }> {
	const corpus = options.sourceText;
	try {
		const built = buildPrompt('normalize_profile', {
			partialProfile: heuristic,
			lang: options.lang ?? 'en'
		});
		const raw = await options.provider.completeJson<{
			identity?: Record<string, unknown>;
			summary?: string;
			experience?: unknown[];
			education?: unknown[];
			skills?: unknown[];
			languages?: unknown[];
			links?: unknown[];
			needs_user_input?: unknown[];
		}>({
			messages: built.messages,
			schema: built.schema,
			timeoutMs: 45_000
		});

		const identity = {
			fullName:
				grounded(
					typeof raw.identity?.fullName === 'string' ? raw.identity.fullName : undefined,
					corpus
				) ?? heuristic.identity.fullName,
			email:
				grounded(
					typeof raw.identity?.email === 'string' ? raw.identity.email : undefined,
					corpus
				) ?? heuristic.identity.email,
			phone:
				grounded(
					typeof raw.identity?.phone === 'string' ? raw.identity.phone : undefined,
					corpus
				) ?? heuristic.identity.phone,
			location:
				grounded(
					typeof raw.identity?.location === 'string' ? raw.identity.location : undefined,
					corpus
				) ?? heuristic.identity.location,
			headline:
				grounded(
					typeof raw.identity?.headline === 'string' ? raw.identity.headline : undefined,
					corpus
				) ?? heuristic.identity.headline
		};

		const experience = Array.isArray(raw.experience)
			? raw.experience
					.map((item) => {
						if (!item || typeof item !== 'object') return null;
						const row = item as Record<string, unknown>;
						const company = grounded(
							typeof row.company === 'string' ? row.company : undefined,
							corpus
						);
						const title = grounded(typeof row.title === 'string' ? row.title : undefined, corpus);
						if (!company && !title) return null;
						const bullets = asStringArray(row.bullets, corpus);
						return {
							id: typeof row.id === 'string' ? row.id : cryptoRandomId(),
							company,
							title,
							start: grounded(typeof row.start === 'string' ? row.start : undefined, corpus),
							end: grounded(typeof row.end === 'string' ? row.end : undefined, corpus),
							location: grounded(
								typeof row.location === 'string' ? row.location : undefined,
								corpus
							),
							bullets
						};
					})
					.filter(Boolean)
			: [];

		const education = Array.isArray(raw.education)
			? raw.education
					.map((item) => {
						if (!item || typeof item !== 'object') return null;
						const row = item as Record<string, unknown>;
						const school = grounded(
							typeof row.school === 'string' ? row.school : undefined,
							corpus
						);
						const degree = grounded(
							typeof row.degree === 'string' ? row.degree : undefined,
							corpus
						);
						if (!school && !degree) return null;
						return {
							id: typeof row.id === 'string' ? row.id : cryptoRandomId(),
							school,
							degree,
							start: grounded(typeof row.start === 'string' ? row.start : undefined, corpus),
							end: grounded(typeof row.end === 'string' ? row.end : undefined, corpus),
							details: asStringArray(row.details, corpus)
						};
					})
					.filter(Boolean)
			: [];

		const skills = asStringArray(raw.skills, corpus);
		const languages = asStringArray(raw.languages, corpus);
		const links = asStringArray(raw.links, corpus);
		const needsUserInput = asStringArray(raw.needs_user_input, corpus);

		const profile = emptyProfile({
			id: heuristic.id,
			identity,
			summary: grounded(raw.summary, corpus) ?? heuristic.summary,
			experience: experience.length ? (experience as Profile['experience']) : heuristic.experience,
			leadership: heuristic.leadership,
			education: education.length ? (education as Profile['education']) : heuristic.education,
			skills: skills.length ? skills : heuristic.skills,
			languages: languages.length ? languages : heuristic.languages,
			links: links.length ? links : heuristic.links,
			certifications: heuristic.certifications,
			rawSources: heuristic.rawSources,
			needsUserInput: needsUserInput.length ? needsUserInput : heuristic.needsUserInput
		});

		return { profile, via: 'llm' };
	} catch {
		return { profile: heuristic, via: 'deterministic' };
	}
}

export function providerFromConnection(
	connection: AiConnection | null | undefined
): LlmProvider | null {
	if (!connection || connection.status !== 'ready') return null;
	return resolveProvider(connection);
}
