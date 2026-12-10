import { describe, expect, it } from 'vitest';
import { emptyJobTarget } from '$lib/domain/application';
import { emptyProfile, type Profile } from '$lib/domain/profile';
import { buildJobSpec } from '$lib/job/job-spec';
import { profileEvidenceSpans } from '$lib/profile/evidence';
import { buildFitMap, FIT_EVIDENCE_MAX, type FitMap } from './fit-map';
import { fitMapToText, type FitMapTextLabels } from './fit-map-text';

const LABELS: FitMapTextLabels = {
	provenance: 'Based only on your profile. The job posting is not used as evidence.',
	mustHave: 'Must-have',
	keyword: 'Keywords',
	evidenced: 'evidenced',
	weak: 'weak',
	notFound: 'não encontrei menção no seu perfil',
	moreEvidence: (n) => `+${n} more`
};

function spec(mustHave: string[], keywords: string[] = []) {
	return { mustHave, keywords, excerpt: '' };
}

function profile(partial: Parameters<typeof emptyProfile>[0]): Profile {
	return emptyProfile({ id: 'profile-jordan', ...partial });
}

function expectQuotesLiteral(map: FitMap, person: Profile) {
	const spans = profileEvidenceSpans(person);
	for (const item of map.items) {
		for (const ev of item.evidence) {
			expect(ev.quote.length).toBeGreaterThan(0);
			const host = spans.find((span) => span.ref.path === ev.ref.path);
			expect(host, `missing span ${ev.ref.path}`).toBeTruthy();
			expect(host!.text.includes(ev.quote)).toBe(true);
		}
	}
}

describe('buildFitMap gates', () => {
	const person = profile({ skills: ['TypeScript'] });

	it('returns jd_empty when spec has no mustHave and no keywords', () => {
		expect(buildFitMap({ spec: spec([], []), profile: person, lang: 'en' })).toEqual({
			ok: false,
			code: 'jd_empty'
		});
		const job = emptyJobTarget({ companyName: 'Acme Cloud', rawText: '' });
		expect(
			buildFitMap({
				spec: buildJobSpec(job),
				profile: person,
				lang: 'en',
				jobText: job.rawText
			})
		).toEqual({
			ok: false,
			code: 'jd_empty'
		});
	});

	it('returns profile_empty when the corpus matches wizard profileHasEvidence', () => {
		const identityOnly = profile({
			identity: {
				fullName: 'Jordan Example',
				email: 'jordan.java@example.com',
				headline: 'JavaScript'
			}
		});
		expect(buildFitMap({ spec: spec(['JavaScript']), profile: identityOnly, lang: 'en' })).toEqual({
			ok: false,
			code: 'profile_empty'
		});
		expect(buildFitMap({ spec: spec(['JavaScript']), profile: null, lang: 'pt' })).toEqual({
			ok: false,
			code: 'profile_empty'
		});
	});

	it('prefers jd_empty when both spec and profile are empty', () => {
		expect(
			buildFitMap({ spec: spec([], []), profile: emptyProfile({ id: 'empty' }), lang: 'en' })
		).toEqual({ ok: false, code: 'jd_empty' });
	});
});

describe('buildFitMap matching', () => {
	it('is deterministic: same input, identical output', () => {
		const person = profile({
			skills: ['TypeScript', 'PostgreSQL'],
			experience: [
				{
					id: 'exp-1',
					company: 'Acme Cloud',
					title: 'Platform Engineer',
					bullets: ['Shipped TypeScript services.']
				}
			]
		});
		const input = {
			spec: spec(['TypeScript'], ['PostgreSQL', 'GraphQL']),
			profile: person,
			lang: 'en' as const
		};
		const a = buildFitMap(input);
		const b = buildFitMap(input);
		expect(a).toEqual(b);
	});

	it('keeps JobSpec order: mustHave first, then keywords; never sorts by status', () => {
		const person = profile({ skills: ['GraphQL'] });
		const result = buildFitMap({
			spec: spec(['Java', 'Spring Boot'], ['GraphQL', 'Redis']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.map.items.map((item) => item.term)).toEqual([
			'Java',
			'Spring Boot',
			'GraphQL',
			'Redis'
		]);
		expect(result.map.items.map((item) => item.origin)).toEqual([
			'mustHave',
			'mustHave',
			'keyword',
			'keyword'
		]);
		expect(result.map.items[2]?.status).toBe('evidenced');
		expect(result.map.items[0]?.status).toBe('not_found');
	});

	it('does not duplicate a keyword that already appears as mustHave', () => {
		const person = profile({ skills: ['TypeScript'] });
		const result = buildFitMap({
			spec: spec(['TypeScript'], ['typescript', 'GraphQL']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.map.items.map((item) => item.term)).toEqual(['TypeScript', 'GraphQL']);
		expect(result.map.items[0]?.origin).toBe('mustHave');
	});

	it('does not treat java as a substring of javascript', () => {
		const jsOnly = profile({ skills: ['JavaScript'] });
		const javaOnly = profile({ skills: ['Java'] });
		const jsResult = buildFitMap({ spec: spec(['Java']), profile: jsOnly, lang: 'en' });
		const javaResult = buildFitMap({ spec: spec(['JavaScript']), profile: javaOnly, lang: 'en' });
		expect(jsResult.ok && jsResult.map.items[0]?.status).toBe('not_found');
		expect(javaResult.ok && javaResult.map.items[0]?.status).toBe('not_found');
		const both = buildFitMap({ spec: spec(['Java', 'JavaScript']), profile: jsOnly, lang: 'en' });
		expect(both.ok && both.map.items.map((item) => [item.term, item.status])).toEqual([
			['Java', 'not_found'],
			['JavaScript', 'evidenced']
		]);
	});

	it('matches exact, then folded accents/case, then alias', () => {
		const person = profile({
			skills: ['TypeScript', 'JavaScript', 'Kubernetes', 'PostgreSQL', 'Node.js'],
			summary: 'Experiência com integração contínua.'
		});
		const result = buildFitMap({
			spec: spec(['TypeScript', 'experiência', 'JS', 'K8s', 'Postgres', 'Node']),
			profile: person,
			lang: 'pt'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const byTerm = Object.fromEntries(result.map.items.map((item) => [item.term, item]));
		expect(byTerm.TypeScript?.evidence[0]?.matchedBy).toBe('exact');
		expect(byTerm['experiência']?.evidence[0]?.matchedBy).toBe('folded');
		expect(byTerm.JS?.evidence[0]?.matchedBy).toBe('alias');
		expect(byTerm.JS?.evidence[0]?.matchedForm).toBe('JavaScript');
		expect(byTerm.K8s?.evidence[0]?.matchedBy).toBe('alias');
		expect(byTerm.Postgres?.evidence[0]?.matchedBy).toBe('alias');
		expect(byTerm.Node?.evidence[0]?.matchedBy).toBe('alias');
		expect(byTerm.Node?.evidence[0]?.matchedForm).toBe('Node.js');
	});

	it('does not treat free-text node/C-level/R&D/go-to-market as skill evidence', () => {
		const person = profile({
			summary: 'Walked each node of the graph.',
			experience: [
				{
					id: 'exp-1',
					title: 'Platform Engineer',
					company: 'Acme Cloud',
					bullets: ['Advised C-level stakeholders.', 'Led R&D.', 'Owned go-to-market.']
				}
			]
		});
		const result = buildFitMap({
			spec: spec(['Node.js', 'C', 'R', 'Go']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.map.items.map((item) => [item.term, item.status])).toEqual([
			['Node.js', 'not_found'],
			['C', 'not_found'],
			['R', 'not_found'],
			['Go', 'not_found']
		]);
		for (const item of result.map.items) {
			expect(item.evidence).toEqual([]);
		}
	});

	it('evidences Go, Node, and C when they are listed as skills', () => {
		const person = profile({ skills: ['Go', 'Node', 'C'] });
		const result = buildFitMap({
			spec: spec(['Go', 'Node.js', 'C']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.map.items.map((item) => [item.term, item.status])).toEqual([
			['Go', 'evidenced'],
			['Node.js', 'evidenced'],
			['C', 'evidenced']
		]);
		expect(result.map.items[1]?.evidence[0]?.matchedBy).toBe('alias');
		expect(result.map.items[1]?.evidence[0]?.matchedForm).toBe('Node');
		expect(result.map.items[1]?.evidence[0]?.quote).toBe('Node');
	});

	it('evidences Node.js and C as listed in skills when the spec uses the same forms', () => {
		const person = profile({ skills: ['C', 'Node.js'] });
		const result = buildFitMap({
			spec: spec(['C', 'Node.js']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.map.items.map((item) => [item.term, item.status])).toEqual([
			['C', 'evidenced'],
			['Node.js', 'evidenced']
		]);
		expect(result.map.items[0]?.evidence[0]?.quote).toBe('C');
		expect(result.map.items[1]?.evidence[0]?.quote).toBe('Node.js');
		expectQuotesLiteral(result.map, person);
	});

	it('folds accents before tokenizing so experiencia/gestao match Experiência/Gestão', () => {
		const person = profile({
			summary: 'Experiência em Gestão de times.'
		});
		const result = buildFitMap({
			spec: spec(['experiencia', 'gestao']),
			profile: person,
			lang: 'pt'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const byTerm = Object.fromEntries(result.map.items.map((item) => [item.term, item]));
		expect(byTerm.experiencia?.status).toBe('evidenced');
		expect(byTerm.experiencia?.evidence[0]?.matchedBy).toBe('folded');
		expect(byTerm.experiencia?.evidence[0]?.quote).toBe('Experiência');
		expect(person.summary?.includes(byTerm.experiencia?.evidence[0]?.quote ?? '')).toBe(true);
		expect(byTerm.gestao?.status).toBe('evidenced');
		expect(byTerm.gestao?.evidence[0]?.quote).toBe('Gestão');
	});

	it('never uses a PT/EN stopword as a significant token or quote', () => {
		const person = profile({
			experience: [
				{
					id: 'exp-1',
					title: 'Engineer',
					company: 'Acme Cloud',
					bullets: ['Trabalho de escritório.']
				}
			]
		});
		const result = buildFitMap({
			spec: spec(['gestão de projetos']),
			profile: person,
			lang: 'pt'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const item = result.map.items[0];
		expect(item?.status).toBe('not_found');
		expect(item?.evidence).toEqual([]);
		expect(JSON.stringify(result.map)).not.toContain('"quote":"de"');
	});

	it('marks weak when only some tokens of a multi-token term appear in the same span', () => {
		const person = profile({
			experience: [
				{
					id: 'exp-1',
					company: 'Acme Cloud',
					title: 'Platform Engineer',
					bullets: ['Operated Spring services.', 'Wrote Boot scripts.']
				}
			]
		});
		const result = buildFitMap({ spec: spec(['Spring Boot']), profile: person, lang: 'en' });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const item = result.map.items[0];
		expect(item?.status).toBe('weak');
		expect(item?.evidence.length).toBeGreaterThan(0);
		expect(item?.evidence[0]?.quote.length).toBeGreaterThan(0);
		const together = profile({ skills: ['Used Spring Boot in production.'] });
		const full = buildFitMap({ spec: spec(['Spring Boot']), profile: together, lang: 'en' });
		expect(full.ok && full.map.items[0]?.status).toBe('evidenced');
	});

	it('caps evidence at 3 and reports evidenceTotal when more spans match', () => {
		const person = profile({
			skills: ['TypeScript'],
			summary: 'TypeScript daily.',
			experience: [
				{
					id: 'exp-1',
					title: 'Platform Engineer',
					company: 'Acme Cloud',
					bullets: ['TypeScript APIs.', 'More TypeScript.', 'Still TypeScript.']
				}
			],
			certifications: ['TypeScript workshop']
		});
		const result = buildFitMap({ spec: spec(['TypeScript']), profile: person, lang: 'en' });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const item = result.map.items[0];
		expect(item?.evidence.length).toBe(FIT_EVIDENCE_MAX);
		expect(item?.evidenceTotal).toBeGreaterThan(FIT_EVIDENCE_MAX);
	});

	it('emits canonical paths', () => {
		const person = profile({
			experience: [
				{
					id: 'exp-1',
					title: 'Platform Engineer',
					company: 'Acme Cloud',
					bullets: ['Did other work.']
				},
				{
					id: 'exp-2',
					title: 'Software Engineer',
					company: 'Northwind Labs',
					bullets: ['Owned PostgreSQL clusters.']
				}
			]
		});
		const result = buildFitMap({ spec: spec(['PostgreSQL']), profile: person, lang: 'en' });
		expect(result.ok && result.map.items[0]?.evidence[0]?.ref.path).toBe(
			'experience[1].bullets[0]'
		);
	});

	it('never uses the vacancy as evidence of itself', () => {
		const job = emptyJobTarget({
			companyName: 'Acme Cloud',
			jobTitle: 'Java Engineer',
			rawText: `Acme Cloud is hiring a Java Engineer.

Requirements:
- Java
- Kubernetes
`
		});
		const derived = buildJobSpec(job);
		const person = profile({
			skills: ['TypeScript'],
			identity: { email: 'jordan.java@example.com', headline: 'JavaScript' }
		});
		const result = buildFitMap({ spec: derived, profile: person, lang: 'en' });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const java = result.map.items.find((item) => /^java$/i.test(item.term));
		expect(java?.status).toBe('not_found');
		expect(java?.evidence).toEqual([]);
		for (const item of result.map.items) {
			for (const ev of item.evidence) {
				expect(job.rawText.includes(ev.quote) && !person.skills.join(' ').includes(ev.quote)).toBe(
					false
				);
			}
		}
	});

	it('requires non-empty evidence for evidenced and weak', () => {
		const person = profile({
			skills: ['TypeScript'],
			experience: [
				{
					id: 'exp-1',
					title: 'Engineer',
					company: 'Acme Cloud',
					bullets: ['Operated Spring services.']
				}
			]
		});
		const result = buildFitMap({
			spec: spec(['TypeScript', 'Spring Boot', 'Rust']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		for (const item of result.map.items) {
			if (item.status === 'evidenced' || item.status === 'weak') {
				expect(item.evidence.length).toBeGreaterThan(0);
			} else {
				expect(item.evidence).toEqual([]);
				expect(item.evidenceTotal).toBe(0);
			}
		}
		expect(result.map.summary.mustHave.total).toBe(
			result.map.summary.mustHave.evidenced +
				result.map.summary.mustHave.weak +
				result.map.summary.mustHave.not_found
		);
	});

	it('keeps every quote a literal substring of the profile corpus', () => {
		const person = profile({
			summary: 'Builds APIs.',
			skills: ['TypeScript', 'JavaScript'],
			experience: [
				{
					id: 'exp-1',
					title: 'Platform Engineer',
					company: 'Acme Cloud',
					bullets: ['Shipped TypeScript services.', 'Kubernetes on the side.']
				}
			],
			certifications: ['Certified Kubernetes Administrator']
		});
		const result = buildFitMap({
			spec: spec(['TypeScript', 'K8s', 'Spring Boot'], ['GraphQL']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expectQuotesLiteral(result.map, person);
		expect(result.map.limits).toEqual({
			mustHaveMax: 15,
			keywordMax: 12,
			specSource: 'derived'
		});
		expect(result.map.schemaVersion).toBe(1);
	});
});

describe('fitMapToText', () => {
	it('renders labels, literal quotes, and the not-found phrasing', () => {
		const person = profile({ skills: ['TypeScript'] });
		const result = buildFitMap({
			spec: spec(['TypeScript', 'Rust']),
			profile: person,
			lang: 'pt'
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const text = fitMapToText(result.map, LABELS);
		expect(text).toContain(LABELS.provenance);
		expect(text).toContain('TypeScript');
		expect(text).toContain('evidenced');
		expect(text).toContain('“TypeScript”');
		expect(text).toContain('skills[0]');
		expect(text).toContain('Rust');
		expect(text).toContain(LABELS.notFound);
		expect(text).not.toMatch(/reprov|reject|unqualified/i);
	});
});
