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

	it.each([
		['Did not use Terraform.'],
		['Nunca usei Terraform.'],
		['Terraform was not used.'],
		['Terraform: no practical experience'],
		['Built a React application without Terraform.']
	])('does not treat a negated skill as proof: %s', (summary) => {
		const person = profile({ summary });
		const result = buildFitMap({ spec: spec(['Terraform']), profile: person, lang: 'en' });
		expect(result.ok && result.map.items[0]?.status).toBe('not_found');
	});

	it.each([
		['pt', 'Montou um painel no Tableau para acompanhar atrasos.', 'evidenced'],
		['pt', 'No Tableau, montou um painel de incidentes.', 'evidenced'],
		['pt', 'Montou um painel sem usar Tableau.', 'not_found'],
		['pt', 'Não trabalhou no Tableau.', 'not_found'],
		['pt', 'No Tableau.', 'not_found'],
		['pt', 'No Tableau was used.', 'not_found'],
		['en', 'Montou um painel no Tableau para acompanhar atrasos.', 'evidenced'],
		['en', 'No Tableau was used.', 'not_found'],
		['en', 'Built dashboards with no Tableau.', 'not_found']
	] as const)('interprets bare no using the source clause (%s): %s', (lang, bullet, status) => {
		const person = profile({
			experience: [{ id: 'analytics', company: 'Example', bullets: [bullet] }]
		});
		const result = buildFitMap({ spec: spec(['Tableau']), profile: person, lang });
		expect(result.ok && result.map.items[0]?.status).toBe(status);
		if (result.ok && status === 'evidenced') {
			expect(result.map.items[0]?.evidence[0]?.ref.path).toBe('experience[0].bullets[0]');
			expectQuotesLiteral(result.map, person);
		}
	});

	it('distinguishes an affirmative clause and cites role work before introductory text', () => {
		const person = profile({
			summary: 'Terraform daily.',
			experience: [
				{
					id: 'job-1',
					company: 'Terraform',
					title: 'Engineer',
					bullets: ['Did not use Terraform on the old stack, but used Terraform for the migration.']
				}
			]
		});
		const result = buildFitMap({ spec: spec(['Terraform']), profile: person, lang: 'en' });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.map.items[0]?.evidenceTotal).toBe(2);
		expect(result.map.items[0]?.evidence[0]?.ref.path).toBe('experience[0].bullets[0]');
		expectQuotesLiteral(result.map, person);
	});

	it('does not use new/model/week alone as evidence of a specific tool or schedule', () => {
		const person = profile({ summary: 'Built a new billing model every week.' });
		const result = buildFitMap({
			spec: spec(
				['New Relic', 'Availability to work in a hybrid model 3 times a week'],
				['new', 'week']
			),
			profile: person,
			lang: 'en'
		});
		expect(result.ok && result.map.items.map((item) => [item.term, item.status])).toEqual([
			['New Relic', 'not_found'],
			['Availability to work in a hybrid model 3 times a week', 'not_found']
		]);
	});

	it('uses related cloud experience as partial, not as proof of the full requirement', () => {
		const person = profile({
			experience: [
				{
					id: 'role-aws',
					title: 'Engineer',
					company: 'Example',
					bullets: ['Built production services with AWS Lambda and API Gateway.']
				}
			]
		});
		const result = buildFitMap({
			spec: spec(['Hands-on experience with serverless solutions within the AWS ecosystem']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok && result.map.items[0]?.status).toBe('weak');
		expect(result.ok && result.map.items[0]?.evidence[0]?.ref.path).toBe(
			'experience[0].bullets[0]'
		);
	});

	it('credits role-owned AWS serverless work but not an unproved compound requirement', () => {
		const person = profile({
			experience: [
				{
					id: 'role-aws',
					company: 'Example',
					title: 'Engineer',
					bullets: ['Implementei serviços serverless na AWS com integração de pagamentos.']
				}
			]
		});
		const result = buildFitMap({
			spec: spec([
				'Hands-on experience with serverless solutions within the AWS ecosystem',
				'Experience with AWS serverless and Terraform'
			]),
			profile: person,
			lang: 'en'
		});
		expect(result.ok && result.map.items.map((item) => item.status)).toEqual(['evidenced', 'weak']);
		if (result.ok) expectQuotesLiteral(result.map, person);
	});

	it('shows Portuguese testing evidence without upgrading a full testing-method requirement', () => {
		const person = profile({
			experience: [
				{
					id: 'testing',
					company: 'Example',
					title: 'Engineer',
					bullets: ['Automatizei testes de integração no pipeline.']
				}
			]
		});
		const result = buildFitMap({
			spec: spec([
				'Strong knowledge of software testing practices including unit and integration testing'
			]),
			profile: person,
			lang: 'en'
		});
		expect(result.ok && result.map.items[0]?.status).toBe('weak');
		expect(result.ok && result.map.items[0]?.evidence[0]?.quote).toBe(
			'Automatizei testes de integração no pipeline'
		);
	});

	it.each([
		['Advanced English', 'Spanish — advanced; English — basic', 'not_found'],
		['Advanced English', 'Spanish — advanced, English — basic', 'not_found'],
		['Advanced English', 'English — C1', 'weak'],
		['English B2', 'English — C1', 'evidenced'],
		['English C1', 'English — B1', 'not_found'],
		['Inglês avançado', 'Inglês — avançado', 'evidenced']
	])('uses only the stated level for the named language: %s / %s', (term, language, status) => {
		const person = profile({ languages: [language], skills: ['Advanced platform engineering'] });
		const result = buildFitMap({ spec: spec([term]), profile: person, lang: 'en' });
		expect(result.ok && result.map.items[0]?.status).toBe(status);
		if (result.ok) expectQuotesLiteral(result.map, person);
	});

	it('shows a relevant degree for review without asserting the job’s education threshold is met', () => {
		const person = profile({
			education: [
				{ id: 'degree', school: 'Example School', degree: 'Bacharelado em Engenharia', details: [] }
			]
		});
		const result = buildFitMap({
			spec: spec(['Bachelor’s degree in Computer Science or equivalent experience']),
			profile: person,
			lang: 'en'
		});
		expect(result.ok && result.map.items[0]?.status).toBe('weak');
		expect(result.ok && result.map.items[0]?.evidence[0]?.quote).toBe('Bacharelado em Engenharia');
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

describe('working-hours requirements', () => {
	it.each([
		{
			lang: 'en' as const,
			language: 'English B2',
			entry: 'English: C1',
			schedule: 'Availability during U.S. business hours',
			combined: 'English B2 and availability during U.S. business hours',
			metric: 'Cut setup time from 5 days to under 4 hours',
			available: 'Available to work U.S. business hours',
			historical: 'Previously worked U.S. business hours',
			negated: 'Not available to work U.S. business hours'
		},
		{
			lang: 'pt' as const,
			language: 'Inglês B2',
			entry: 'Inglês: C1',
			schedule: 'Disponibilidade no horário comercial dos EUA',
			combined: 'Inglês B2 e disponibilidade no horário comercial dos EUA',
			metric: 'Reduzi o tempo de configuração de 5 dias para menos de 4 horas',
			available: 'Disponível para trabalhar no horário comercial dos EUA',
			historical: 'Trabalhei anteriormente no horário comercial dos EUA',
			negated: 'Não estou disponível para trabalhar no horário comercial dos EUA'
		}
	])('requires explicit current availability in $lang', (c) => {
		const check = (summary: string) => {
			const person = profile({
				summary,
				languages: [c.entry],
				experience: [
					{ id: 'platform', title: 'Engineer', company: 'Workshop', bullets: [c.metric] }
				]
			});
			const result = buildFitMap({
				spec: spec([c.language, c.schedule, c.combined]),
				profile: person,
				lang: c.lang
			});
			expect(result.ok).toBe(true);
			if (!result.ok) throw new Error('Fit not available');
			expectQuotesLiteral(result.map, person);
			return result.map.items;
		};

		for (const summary of ['', c.historical, c.negated]) {
			const [language, schedule, combined] = check(summary);
			expect(language?.status).toBe('evidenced');
			expect(schedule).toMatchObject({ status: 'not_found', evidence: [] });
			expect(combined).toMatchObject({ status: 'weak', evidence: [{ quote: c.entry }] });
		}
		expect(check(c.available)[1]).toMatchObject({
			status: 'evidenced',
			evidence: [{ quote: c.available }]
		});
	});
});

describe('hybrid work availability', () => {
	it.each([
		{
			lang: 'en' as const,
			term: 'Hybrid work in Example City three days per week',
			bullet: 'Cut environment setup from 5 days to under 4 hours by automating a workflow.',
			available: 'I am available for hybrid work in Example City three days per week.',
			mismatch: 'I am available for hybrid work in Example City two days per week.',
			otherPlace: 'I am available for hybrid work in Other City three days per week.',
			previous: 'Previously did hybrid work in Example City three days per week.',
			negative: 'I am not available for hybrid work in Example City three days per week.',
			location: 'Example City'
		},
		{
			lang: 'pt' as const,
			term: 'Trabalho híbrido em Cidade Exemplo três dias por semana',
			bullet: 'Reduzi a preparação do ambiente de 5 dias para menos de 4 horas.',
			available: 'Estou disponível para trabalho híbrido em Cidade Exemplo três dias por semana.',
			mismatch: 'Estou disponível para trabalho híbrido em Cidade Exemplo dois dias por semana.',
			otherPlace: 'Estou disponível para trabalho híbrido em Outra Cidade três dias por semana.',
			previous: 'Antes fiz trabalho híbrido em Cidade Exemplo três dias por semana.',
			negative:
				'Não estou disponível para trabalho híbrido em Cidade Exemplo três dias por semana.',
			location: 'Cidade Exemplo'
		}
	])('does not reuse delivery time as availability ($lang)', (c) => {
		const check = (summary: string) => {
			const person = profile({
				summary,
				identity: { fullName: 'Example Candidate', location: c.location },
				experience: [
					{
						id: 'role',
						company: 'Example Company',
						location: c.location,
						bullets: [c.bullet]
					}
				]
			});
			const result = buildFitMap({ spec: spec([c.term]), profile: person, lang: c.lang });
			if (!result.ok) throw new Error('Fit not available');
			expectQuotesLiteral(result.map, person);
			return result.map.items[0];
		};
		for (const summary of ['', c.location, c.mismatch, c.otherPlace, c.previous, c.negative]) {
			expect(check(summary)).toMatchObject({ status: 'not_found', evidence: [] });
		}
		expect(check(c.available)).toMatchObject({
			status: 'evidenced',
			evidence: [{ quote: c.available, ref: { section: 'summary' } }]
		});
	});
});

describe('role-owned technical components', () => {
	it.each([
		{
			lang: 'en' as const,
			req: [
				'SQL and NoSQL databases',
				'Distributed systems and AWS',
				'Hands-on AWS serverless experience',
				'MongoDB'
			],
			db: 'Led a zero-downtime PostgreSQL database upgrade with Amazon Aurora.',
			workflow:
				'Cut platform setup time by automating a Step Functions recovery using a Lambda workflow.',
			negative: [
				['Watched a training demo on Step Functions and Lambda.'],
				['Automated a classroom simulation with Step Functions and Lambda.'],
				['Automated Step Functions without using Lambda.'],
				['Automated Step Functions.', 'Implemented a generic Lambda expression.']
			],
			direct: 'Built services with MongoDB.'
		},
		{
			lang: 'pt' as const,
			req: [
				'Bancos SQL e NoSQL',
				'Sistemas distribuídos e AWS',
				'Experiência prática com arquitetura serverless na AWS',
				'MongoDB'
			],
			db: 'Liderou a atualização do banco PostgreSQL no Amazon Aurora, sem downtime.',
			workflow:
				'Reduziu a preparação do ambiente automatizando a recuperação de Step Functions com um workflow Lambda.',
			negative: [
				['Acompanhou um tutorial sobre Step Functions e Lambda.'],
				['Automatizou uma simulação de Step Functions e Lambda.'],
				['Automatizou Step Functions sem usar Lambda.'],
				['Automatizou Step Functions.', 'Implementou uma expressão Lambda genérica.']
			],
			direct: 'Implementou serviços de MongoDB.'
		}
	])('keeps technology components below a full Fit match ($lang)', (c) => {
		const fit = (bullets: string[]) => {
			const person = profile({
				experience: [
					{ id: 'database', company: 'Example Studio', bullets: [c.db] },
					{ id: 'workflow', company: 'Example Studio', bullets }
				]
			});
			const result = buildFitMap({ spec: spec(c.req), profile: person, lang: c.lang });
			if (!result.ok) throw new Error('Fit not available');
			expectQuotesLiteral(result.map, person);
			return result.map.items;
		};
		const items = fit([c.workflow, c.direct]);
		expect(items.map(({ status }) => status)).toEqual(['weak', 'weak', 'weak', 'evidenced']);
		expect(items[0]?.evidence[0]?.ref.path).toBe('experience[0].bullets[0]');
		expect(items[2]?.evidence.map(({ ref }) => ref.path)).toEqual(['experience[1].bullets[0]']);
		for (const bullets of c.negative) {
			expect(fit(bullets)[2]).toMatchObject({ status: 'not_found', evidence: [] });
		}
	});
});

describe('professional operational evidence scope', () => {
	it.each([
		{
			lang: 'en' as const,
			ownership: 'Own production deployment pipelines',
			admin: 'Administer production Kubernetes clusters',
			staging: 'Built and maintained staging deployment pipelines using GitHub Actions.',
			observer: 'Observed a production deployment after it finished; did not own the pipelines.',
			observerOnly: 'Only observed a production deployment.',
			stagingWithDenial:
				'Built staging deployment pipelines, did not own production deployment pipelines.',
			stagingReceipt: 'Built staging deployment pipelines',
			tutorial: 'Completed a Kubernetes tutorial in a local training lab.',
			tutorialExact: 'Completed a tutorial: Administer production Kubernetes clusters.',
			labWork: 'Built production Kubernetes clusters in a local training lab.',
			owned: 'I own production deployment pipelines.',
			administered: 'I administer production Kubernetes clusters.',
			mixed: 'Observed a production deployment and then administer production Kubernetes clusters.',
			trainer: 'I administer production Kubernetes clusters and train new engineers.',
			trainingPlatform: 'I administer production Kubernetes clusters for a training platform.',
			afterWorkTutorial:
				'I administer production Kubernetes clusters and completed a tutorial in a training lab.',
			certification: 'Kubernetes administration certification',
			learning: 'Kubernetes tutorial',
			other: 'TypeScript'
		},
		{
			lang: 'pt' as const,
			ownership: 'Responsabilidade por pipelines de implantação em produção',
			admin: 'Administração de clusters Kubernetes em produção',
			staging: 'Implementei pipelines de implantação em homologação com GitHub Actions.',
			observer: 'Observei uma implantação em produção; não fui responsável pelos pipelines.',
			observerOnly: 'Apenas observei uma implantação em produção.',
			stagingWithDenial:
				'Implementei pipelines de implantação em homologação, não fui responsável pelos pipelines de implantação em produção.',
			stagingReceipt: 'Implementei pipelines de implantação em homologação',
			tutorial: 'Concluí um tutorial de Kubernetes em laboratório de treinamento.',
			tutorialExact: 'Concluí um tutorial: Administração de clusters Kubernetes em produção.',
			labWork:
				'Realizei a administração de clusters Kubernetes em produção em um laboratório de treinamento.',
			owned: 'Assumi responsabilidade por pipelines de implantação em produção.',
			administered: 'Realizei a administração de clusters Kubernetes em produção.',
			mixed:
				'Observei uma implantação em produção e depois realizei a administração de clusters Kubernetes em produção.',
			trainer: 'Realizei a administração de clusters Kubernetes em produção e treinei a equipe.',
			trainingPlatform:
				'Realizei a administração de clusters Kubernetes em produção para uma plataforma de treinamento.',
			afterWorkTutorial:
				'Realizei a administração de clusters Kubernetes em produção e concluí um tutorial em laboratório de treinamento.',
			certification: 'Certificação em administração de Kubernetes',
			learning: 'tutorial de Kubernetes',
			other: 'TypeScript'
		}
	])('keeps observed and training-only claims out of operational proof ($lang)', (c) => {
		const run = (bullets: string[], requirements: string[]) => {
			const person = profile({
				experience: bullets.map((bullet, i) => ({
					id: 'role-' + i,
					title: 'Developer',
					company: 'Example Studio',
					bullets: [bullet]
				}))
			});
			const fit = buildFitMap({ spec: spec(requirements), profile: person, lang: c.lang });
			if (!fit.ok) throw new Error(fit.code);
			expectQuotesLiteral(fit.map, person);
			return fit.map.items;
		};
		const [ownership, admin] = run([c.staging, c.observer, c.tutorial], [c.ownership, c.admin]);
		expect(ownership?.status).toBe('weak');
		expect(ownership?.evidence.map(({ ref }) => ref.path)).toEqual(['experience[0].bullets[0]']);
		expect(admin).toMatchObject({ status: 'not_found', evidence: [] });
		for (const bullet of [c.tutorialExact, c.labWork, c.observer, c.observerOnly]) {
			expect(run([bullet], [c.admin])[0]).toMatchObject({ status: 'not_found', evidence: [] });
		}
		const scoped = run([c.stagingWithDenial], [c.ownership])[0];
		expect(scoped?.status).toBe('weak');
		expect(scoped?.evidence[0]?.quote).toBe(c.stagingReceipt);
		expect(run([c.owned], [c.ownership])[0]?.status).toBe('evidenced');
		for (const bullet of [
			c.administered,
			c.trainer,
			c.trainingPlatform,
			c.afterWorkTutorial,
			c.mixed
		]) {
			const item = run([bullet], [c.admin])[0];
			expect(item?.status, bullet).toBe('evidenced');
			expect(item?.evidence[0]?.quote.toLowerCase()).toBe(c.admin.toLowerCase());
		}
		expect(run([c.tutorial], [c.learning])[0]?.status).toBe('evidenced');
		expect(run([c.certification], [c.certification])[0]?.status).toBe('evidenced');
		expect(run([`${c.tutorial}; TypeScript`], [c.other])[0]?.status).toBe('evidenced');
	});
});
