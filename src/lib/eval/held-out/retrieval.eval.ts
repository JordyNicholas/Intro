import { describe, expect, it } from 'vitest';
import { emptyProfile, type Profile } from '$lib/domain/profile';
import { buildFitMap } from '$lib/fit/fit-map';
import { profileEvidenceSpans, type ProfileEvidenceSpan } from '$lib/profile/evidence';
import { foldLower } from '$lib/text/fold';
import { FIXTURE_VERSION, releaseCases } from './fixtures';

const LIMIT = 3;

function scopedSpans(profile: Profile) {
	return profileEvidenceSpans(profile).map((span) => {
		const { section, itemIndex } = span.ref;
		const items =
			section === 'experience' || section === 'leadership' || section === 'education'
				? profile[section]
				: undefined;
		const item = itemIndex === undefined ? undefined : items?.[itemIndex];
		return {
			...span,
			...(item ? { source: { id: item.id, start: item.start, end: item.end } } : {})
		};
	});
}

function evidencePriority(span: ProfileEvidenceSpan) {
	if (span.ref.subIndex !== undefined) return 0;
	if (span.ref.section === 'skills' || span.ref.section === 'certifications') return 1;
	return 2;
}

function rankSpans(fixture: Pick<(typeof releaseCases)[number], 'profile' | 'jobSpec' | 'lang'>) {
	const corpus = scopedSpans(fixture.profile);
	const byPath = new Map(corpus.map((span) => [span.ref.path, span]));
	const result = buildFitMap({
		spec: fixture.jobSpec,
		profile: fixture.profile,
		lang: fixture.lang
	});
	if (!result.ok) return { spans: [], matchedTerms: [] };

	// The fit map orders required terms before other keywords. Take one complete
	// match per term; a repeated skill should not fill the whole context budget.
	const chosen = new Map<string, (typeof corpus)[number]>();
	const matchedTerms: string[] = [];
	for (const item of result.map.items) {
		if (item.status !== 'evidenced') continue;
		matchedTerms.push(foldLower(item.term));
		const candidates = item.evidence.flatMap(({ ref }) => {
			const span = byPath.get(ref.path);
			return span ? [span] : [];
		});
		candidates.sort((a, b) => evidencePriority(a) - evidencePriority(b));
		if (candidates[0]) chosen.set(candidates[0].ref.path, candidates[0]);
	}
	return { spans: [...chosen.values()].slice(0, LIMIT), matchedTerms };
}

function score(spans: readonly ProfileEvidenceSpan[], expected: readonly string[]) {
	const selected = new Set(spans.map(({ ref }) => ref.path));
	const hits = expected.filter((path) => selected.has(path)).length;
	return {
		spans: selected.size,
		recall: hits / expected.length,
		labeledPrecision: selected.size ? hits / selected.size : 0,
		contextBytes: new TextEncoder().encode(JSON.stringify(spans)).byteLength
	};
}

// Evidence for document usefulness, not merely exact mention of a requirement.
// The PT outcome should retain the independently useful rework accomplishment
// even though the posting never asks for it verbatim.
const gold = {
	'en-early-career-transit': ['experience[0].bullets[0]', 'experience[0].bullets[1]'],
	'pt-experienced-operations': ['experience[1].bullets[0]', 'experience[2].bullets[0]']
} as const;

describe('synthetic lexical evidence selection', () => {
	it.each(releaseCases)('compares a full and fixed-budget evidence corpus ($id)', (fixture) => {
		const relevant = gold[fixture.id as keyof typeof gold];
		expect(relevant).toBeDefined();
		const all = scopedSpans(fixture.profile);
		expect(new Set(all.map(({ ref }) => ref.path)).size).toBe(all.length);
		const ranked = rankSpans(fixture);
		const reportedTerms = fixture.requirements.filter(({ term }) =>
			ranked.matchedTerms.includes(foldLower(term))
		);
		const falsePositiveTerms = reportedTerms.filter(({ inProfile }) => !inProfile).length;
		expect(falsePositiveTerms).toBe(0);
		const full = score(all, relevant);
		const prefix = score(all.slice(0, LIMIT), relevant);
		const lexical = score(ranked.spans, relevant);

		expect(full.recall).toBe(1);
		expect(lexical.contextBytes).toBeLessThan(full.contextBytes);
		if (fixture.lang === 'en') {
			expect(prefix.recall).toBe(0);
			expect(lexical.recall).toBe(1);
		} else {
			expect(prefix.recall).toBe(0);
			expect(lexical.recall).toBe(0.5);
			expect(ranked.spans).toEqual([
				expect.objectContaining({
					ref: expect.objectContaining({
						path: 'experience[1].bullets[0]',
						subheading: 'Horizonte Ferro',
						heading: 'Analista de Operações'
					}),
					source: { id: 'horizonte', start: '2021', end: '2023' }
				}),
				expect.objectContaining({
					ref: expect.objectContaining({
						path: 'experience[2].bullets[1]',
						subheading: 'Trama Pátio',
						heading: 'Analista de Processos'
					}),
					source: { id: 'trama', start: '2018', end: '2021' }
				})
			]);
		}

		process.stdout.write(
			`${JSON.stringify({
				eval: 'synthetic-lexical-evidence-v1',
				fixture: fixture.id,
				fixtureVersion: FIXTURE_VERSION,
				lang: fixture.lang,
				limit: LIMIT,
				labels: relevant.length,
				full,
				prefix,
				lexical,
				falsePositiveTerms
			})}\n`
		);
	});

	it('does not combine partial evidence across spans or infer a skill from a similar word', () => {
		const profile = emptyProfile({
			summary: 'Migrated PostgreSQL reporting and wrote go-to-market notes.',
			experience: [
				{ id: 'one', company: 'Example North', bullets: ['Scheduled cluster maintenance'] },
				{ id: 'two', company: 'Example South', bullets: ['Supported Kubernetes rollouts'] }
			]
		});
		const result = rankSpans({
			lang: 'en',
			profile,
			jobSpec: {
				mustHave: ['SQL', 'Go', 'Kubernetes cluster'],
				keywords: [],
				excerpt: 'SQL, Go and Kubernetes cluster experience required.'
			}
		});
		expect(result).toEqual({ spans: [], matchedTerms: [] });
	});
});
