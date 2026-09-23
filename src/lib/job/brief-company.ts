import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, CompanyFact, JobTarget } from '$lib/domain/application';
import { allowlistFromProfileJobFacts, textLooksGrounded } from '$lib/ai/allowlist';
import { buildPrompt } from '$lib/ai/prompts';
import type { Profile } from '$lib/domain/profile';
import { isLabeledMetadataClaim } from '$lib/text/claims';

const THEME_STOP = new Set([
	'the',
	'and',
	'for',
	'with',
	'from',
	'that',
	'this',
	'company',
	'stated',
	'role',
	'location'
]);

function usableClaims(facts: CompanyFact[]): string[] {
	return facts
		.filter((f) => f.status !== 'rejected')
		.map((f) => f.claim.trim())
		.filter((c) => c.length > 12)
		// Keep labeled metadata out of the prose body — lead already names company/role.
		.filter((c) => !isLabeledMetadataClaim(c));
}

/** Deterministic briefing — concatenate grounded claims; no invention. */
export function buildCompanyBriefingDeterministic(input: {
	facts: CompanyFact[];
	companyName?: string;
	jobTitle?: string;
	lang?: 'en' | 'pt';
}): CompanyBriefing {
	const claims = usableClaims(input.facts);
	const name = input.companyName?.trim();
	const lang = input.lang ?? 'en';
	const lead =
		name && input.jobTitle
			? lang === 'pt'
				? `${name} — vaga: ${input.jobTitle}.`
				: `${name} — role: ${input.jobTitle}.`
			: name
				? `${name}.`
				: lang === 'pt'
					? 'Empresa-alvo.'
					: 'Target employer.';

	const body = claims.slice(0, 4).join(' ');
	const summary = [lead, body].filter(Boolean).join(' ').trim();

	const freq = new Map<string, number>();
	for (const claim of claims) {
		for (const w of claim
			.toLowerCase()
			.replace(/[^a-z0-9+#.\s-]/gi, ' ')
			.split(/\s+/)) {
			if (w.length < 4 || THEME_STOP.has(w)) continue;
			freq.set(w, (freq.get(w) ?? 0) + 1);
		}
	}
	const themes = [...freq.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, 5)
		.map(([w]) => w);

	return {
		summary: summary.slice(0, 600),
		themes,
		toneNotes:
			lang === 'pt'
				? 'Tom formal e objetivo; cite apenas fatos aprovados.'
				: 'Formal, concise tone; cite only approved facts.',
		via: 'deterministic',
		updatedAt: new Date().toISOString(),
		lang
	};
}

/** True when a stored briefing can be reused for this generate language. */
export function briefingMatchesLang(
	briefing: CompanyBriefing | null | undefined,
	lang: 'en' | 'pt'
): boolean {
	if (!briefing?.summary) return false;
	// Legacy briefings without lang: treat as reusable only for EN (historical default).
	if (!briefing.lang) return lang === 'en';
	return briefing.lang === lang;
}

export async function briefCompany(
	input: {
		facts: CompanyFact[];
		job?: JobTarget | null;
		profile?: Profile | null;
		userNotes?: string;
		lang?: 'en' | 'pt';
	},
	provider: LlmProvider | null
): Promise<CompanyBriefing> {
	const lang = input.lang ?? 'en';
	const companyName = input.job?.companyName;
	const jobTitle = input.job?.jobTitle;
	const fallback = buildCompanyBriefingDeterministic({
		facts: input.facts,
		companyName,
		jobTitle,
		lang
	});

	const claims = usableClaims(input.facts);
	if (!provider || claims.length === 0) {
		return fallback;
	}

	const allowlist = input.profile
		? allowlistFromProfileJobFacts({
				profile: input.profile,
				job: input.job ?? { source: 'paste', rawText: '', keywords: [] },
				approvedFacts: input.facts.filter((f) => f.status !== 'rejected')
			})
		: ([...claims, companyName, jobTitle, input.userNotes].filter(Boolean) as string[]);

	try {
		const { messages, schema } = buildPrompt('brief_company', {
			lang,
			companyName,
			jobTitle,
			factClaims: claims,
			userNotes: input.userNotes,
			allowlist
		});

		const result = await provider.completeJson<{
			summary?: string;
			themes?: string[];
			toneNotes?: string;
		}>({
			messages,
			schema,
			timeoutMs: 30_000
		});

		const summary = (result.summary ?? '').trim();
		const themes = (result.themes ?? [])
			.map((t) => t.trim())
			.filter(Boolean)
			.slice(0, 8);
		if (summary.length < 40 || themes.length < 1) {
			return fallback;
		}
		if (!textLooksGrounded(summary, allowlist)) {
			return fallback;
		}
		const groundedThemes = themes.filter((t) => textLooksGrounded(t, allowlist) || t.length < 24);
		if (!groundedThemes.length) {
			return fallback;
		}

		return {
			summary: summary.slice(0, 800),
			themes: groundedThemes,
			toneNotes: result.toneNotes?.trim() || fallback.toneNotes,
			via: 'llm',
			updatedAt: new Date().toISOString(),
			lang
		};
	} catch {
		return fallback;
	}
}
