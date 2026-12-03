import type { AiConnection, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, CompanyFact, JobTarget } from '$lib/domain/application';
import * as v from 'valibot';
import { buildPrompt } from '$lib/ai/prompts';
import { MAX_BRIEF_CANDIDATES, MAX_BRIEF_FACTS } from '$lib/ai/prompts/brief_company';
import { jobWithUrlHints } from '$lib/job/job-url';
import { isLabeledMetadataClaim } from '$lib/text/claims';
import { clipAtWord } from '$lib/text/clip';
import { foldToken } from '$lib/text/fold';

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
	'location',
	'para',
	'somos',
	'aqui',
	'como',
	'mais',
	'essa',
	'esse',
	'esta',
	'este',
	'isso',
	'nossa',
	'nosso',
	'nossos',
	'nossas',
	'pela',
	'pelo',
	'pelas',
	'pelos',
	'uma',
	'uns',
	'umas',
	'que',
	'nao',
	'dos',
	'das',
	'com',
	'sem',
	'sobre',
	'entre',
	'quando',
	'onde',
	'muito',
	'todos',
	'todas',
	'todo',
	'toda',
	'seus',
	'suas',
	'seu',
	'sua',
	'voce',
	'voces',
	'eles',
	'elas',
	'esta',
	'estamos',
	'estao',
	'sao',
	'foi',
	'era',
	'ser',
	'tem',
	'ter',
	'num',
	'numa',
	'nos',
	'nas',
	'aos',
	'pt',
	'en'
]);

// The lead already names the company and role; keep metadata labels out of the body.
function usableClaim(claim: string): boolean {
	return claim.length > 12 && !isLabeledMetadataClaim(claim);
}

const BriefSelectionSchema = v.strictObject({
	factRefs: v.pipe(
		v.array(v.pipe(v.string(), v.maxLength(15))),
		v.minLength(1),
		v.maxLength(MAX_BRIEF_FACTS)
	)
});

/** Deterministic briefing — concatenate grounded claims; no invention. */
export function buildCompanyBriefingDeterministic(input: {
	facts: CompanyFact[];
	companyName?: string;
	jobTitle?: string;
	lang?: 'en' | 'pt';
}): CompanyBriefing {
	const claims = input.facts
		.filter((f) => f.status !== 'rejected')
		.map((f) => f.claim.trim())
		.filter(usableClaim);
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

	const body = claims.slice(0, MAX_BRIEF_FACTS).join(' ');
	const summary = [lead, body].filter(Boolean).join(' ').trim();

	const freq = new Map<string, number>();
	for (const claim of claims) {
		for (const raw of foldToken(claim.toLowerCase())
			.replace(/[^a-z0-9+#.\s-]/gi, ' ')
			.split(/\s+/)) {
			const w = foldToken(raw);
			if (w.length < 4 || THEME_STOP.has(w)) continue;
			freq.set(w, (freq.get(w) ?? 0) + 1);
		}
	}
	const themes = [...freq.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, 5)
		.map(([w]) => w);

	return {
		summary: clipAtWord(summary, 600),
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

function prepareBriefing(
	facts: CompanyFact[],
	job: JobTarget | null | undefined,
	lang: 'en' | 'pt'
) {
	const hinted = job ? jobWithUrlHints(job) : undefined;
	const approved = facts.filter((fact) => fact.status === 'approved');
	const metadata = { companyName: hinted?.companyName, jobTitle: hinted?.jobTitle, lang };
	return { hinted, approved, metadata };
}

/** Manual inputs used by generation and by the offline CV cassette harness. */
export function currentCompanyBriefingFallback(input: {
	facts: CompanyFact[];
	job?: JobTarget | null;
	lang?: 'en' | 'pt';
}): CompanyBriefing {
	const { approved, metadata } = prepareBriefing(input.facts, input.job, input.lang ?? 'en');
	return buildCompanyBriefingDeterministic({ ...metadata, facts: approved });
}

export type BriefingConnection = Pick<AiConnection, 'kind' | 'model' | 'baseUrl' | 'endpoint'>;

async function sourceFingerprint(
	job: JobTarget | undefined,
	lang: 'en' | 'pt',
	promptVersion: string,
	provider: LlmProvider,
	connection: Partial<BriefingConnection> | null | undefined,
	candidates: CompanyFact[]
): Promise<string | undefined> {
	// Ambiguous saved IDs cannot identify the selection reliably.
	if (new Set(candidates.map(({ id }) => id)).size !== candidates.length) return undefined;

	try {
		const key = [
			'company-briefing-v1',
			promptVersion,
			lang,
			[provider.id, connection?.kind, connection?.model, connection?.baseUrl, connection?.endpoint],
			job && [job.source, job.url, job.companyName, job.jobTitle, job.rawText],
			candidates.map(({ id, claim, sourceType, sourceUrl }) => [id, claim, sourceType, sourceUrl])
		];
		const digest = await globalThis.crypto.subtle.digest(
			'SHA-256',
			new TextEncoder().encode(JSON.stringify(key))
		);
		return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
			''
		);
	} catch {
		// A runtime without hashing still generates a fresh briefing.
		return undefined;
	}
}

export async function briefCompany(
	input: {
		facts: CompanyFact[];
		job?: JobTarget | null;
		lang?: 'en' | 'pt';
		signal?: AbortSignal;
		cachedBriefing?: CompanyBriefing | null;
		briefingConnection?: Partial<BriefingConnection> | null;
	},
	provider: LlmProvider | null
): Promise<CompanyBriefing> {
	const lang = input.lang ?? 'en';
	const { hinted, approved, metadata } = prepareBriefing(input.facts, input.job, lang);
	const fallback = buildCompanyBriefingDeterministic({ ...metadata, facts: approved });

	const candidates = approved
		.map((fact) => ({ ...fact, claim: fact.claim.trim() }))
		.filter((fact) => usableClaim(fact.claim) && fact.claim.length <= 600)
		.slice(0, MAX_BRIEF_CANDIDATES);
	if (!provider || !candidates.length || input.signal?.aborted) return fallback;
	const sources = new Map(candidates.map((fact, index) => [`company_fact:${index + 1}`, fact]));

	try {
		const { messages, schema, version } = buildPrompt('brief_company', {
			...metadata,
			approvedCompanyFacts: Array.from(sources, ([ref, fact]) => ({ ref, claim: fact.claim }))
		});
		const fingerprint = await sourceFingerprint(
			hinted,
			lang,
			version,
			provider,
			input.briefingConnection,
			candidates
		);
		if (input.signal?.aborted) return fallback;

		const reuse = input.cachedBriefing;
		const ids = reuse?.sourceFactIds;
		if (
			fingerprint &&
			reuse?.sourceFingerprint === fingerprint &&
			reuse.via === 'llm' &&
			reuse.lang === lang &&
			Array.isArray(ids) &&
			ids.length > 0 &&
			ids.length <= MAX_BRIEF_FACTS &&
			new Set(ids).size === ids.length
		) {
			const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
			const selected = ids.map((id) => byId.get(id));
			if (selected.every((fact) => fact !== undefined)) {
				return {
					...buildCompanyBriefingDeterministic({ ...metadata, facts: selected }),
					sourceFactIds: ids,
					sourceFingerprint: fingerprint,
					via: 'llm',
					updatedAt: reuse.updatedAt
				};
			}
		}

		const raw = await provider.completeJson<unknown>({
			messages,
			schema,
			timeoutMs: 30_000,
			skipRepair: true,
			signal: input.signal
		});
		if (input.signal?.aborted) return fallback;
		const parsed = v.safeParse(BriefSelectionSchema, raw);
		if (!parsed.success) return fallback;

		const refs = parsed.output.factRefs;
		if (new Set(refs).size !== refs.length) return fallback;
		const selected: CompanyFact[] = [];
		for (const ref of refs) {
			const fact = sources.get(ref);
			if (!fact) return fallback;
			selected.push(fact);
		}
		return {
			...buildCompanyBriefingDeterministic({ ...metadata, facts: selected }),
			sourceFactIds: selected.map(({ id }) => id),
			sourceFingerprint: fingerprint,
			via: 'llm'
		};
	} catch {
		return fallback;
	}
}
