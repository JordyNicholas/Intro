import { describe, expect, it } from 'vitest';
import {
	allowlistFromProfileFacts,
	allowlistFromProfileJobFacts,
	candidateQuantityCheck,
	keepDraftParagraphsWhenUngrounded,
	keepDraftSectionsWhenUngrounded,
	skillVocabFromJobSpec,
	stripUnsupportedJobSpecSentences,
	textLooksGrounded,
	vocabAllowlistFromJobSpec
} from './allowlist';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { buildJobSpec } from '$lib/job/job-spec';
import { candidateHistory } from '$lib/cv/tailor-schema';

const job: JobTarget = {
	source: 'paste',
	rawText: 'Acme Cloud is hiring a Platform Engineer in Remote.',
	companyName: 'Acme Cloud',
	jobTitle: 'Platform Engineer',
	location: 'Remote',
	keywords: ['platform', 'cloud']
};

const springJob: JobTarget = {
	source: 'paste',
	rawText: `
Backend Engineer
Northwind Labs — Remote

About the role:
We are hiring a backend engineer to build APIs.

Requirements:
- Java
- Spring Boot
- REST
- SQL
- Kafka
- Kubernetes

Nice to have:
- Open Finance
`.trim(),
	companyName: 'Northwind Labs',
	jobTitle: 'Backend Engineer',
	location: 'Remote',
	keywords: ['com', 'ncia']
};

const harborJob: JobTarget = {
	source: 'paste',
	rawText: `
Backend Engineer
Harbor Systems — Remote

Harbor Systems builds operator APIs that stay up.

Requirements:
- Java
- Spring Boot
- Kubernetes
- Kafka
- SQL
`.trim(),
	companyName: 'Harbor Systems',
	jobTitle: 'Backend Engineer',
	location: 'Remote',
	keywords: []
};

describe('allowlistFromProfileJobFacts', () => {
	it('includes profile, job, and approved facts only', () => {
		const profile = emptyProfile({
			identity: { fullName: 'Jane Doe', headline: 'Engineer' },
			experience: [
				{
					id: '1',
					company: 'Acme Cloud',
					title: 'SWE',
					bullets: ['Shipped the billing API']
				}
			],
			skills: ['TypeScript']
		});
		const approved: CompanyFact[] = [
			{
				id: 'f1',
				claim: 'Acme Cloud builds data platforms.',
				sourceType: 'job_post',
				status: 'approved'
			}
		];
		const list = allowlistFromProfileJobFacts({
			profile,
			job,
			approvedFacts: approved
		});
		expect(list).toContain('Jane Doe');
		expect(list).toContain('Acme Cloud');
		expect(list).toContain('Platform Engineer');
		expect(list).toContain('platform');
		expect(list).toContain('cloud');
		expect(list).toContain('Shipped the billing API');
		expect(list).toContain('Acme Cloud builds data platforms.');
		expect(list).not.toContain('Mars colony');
		expect(list.some((item) => item.includes(job.rawText) && item.length > 40)).toBe(false);
	});

	it('omits job title and keywords from candidate-history facts', () => {
		const profile = emptyProfile({
			identity: { fullName: 'Jane Doe', headline: 'Engineer' },
			skills: ['TypeScript']
		});
		const facts = allowlistFromProfileFacts({ profile, approvedFacts: [] });
		expect(facts).toContain('Jane Doe');
		expect(facts).toContain('TypeScript');
		expect(facts).not.toContain('Platform Engineer');
		expect(facts).not.toContain('platform');
		expect(facts).not.toContain('cloud');
	});
});

describe('vocabAllowlistFromJobSpec', () => {
	it('exposes folded JD skills from keywords, mustHave, and excerpt', () => {
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		const blob = vocab.join(' ').toLowerCase();
		expect(blob).toMatch(/spring/);
		expect(blob).toMatch(/kafka|kubernetes/);
		expect(vocab).not.toContain('com');
		expect(vocab).not.toContain('ncia');
	});
});

describe('skillVocabFromJobSpec', () => {
	it('drops keywords that only repeat the vacancy title or company', () => {
		const vacancyTerms = ['Backend Engineer', 'Harbor Systems', 'Remote'];
		const vocab = skillVocabFromJobSpec(buildJobSpec(harborJob), vacancyTerms);
		const blob = vocab.join(' ').toLowerCase();
		expect(blob).not.toMatch(/\bsystems\b/);
		expect(blob).not.toMatch(/\bharbor\b/);
		expect(blob).toMatch(/kubernetes/);
		expect(blob).toMatch(/java|kafka|sql/);
	});

	it('keeps single-char mustHave skills C and R', () => {
		const vocab = skillVocabFromJobSpec({
			keywords: [],
			mustHave: ['C', 'R', 'TypeScript'],
			excerpt: 'Requirements include C, R, and TypeScript.'
		});
		expect(vocab).toEqual(expect.arrayContaining(['C', 'R', 'TypeScript']));
	});

	it('keeps a mustHave skill even when the vacancy title contains it', () => {
		const kubeJob: JobTarget = { ...springJob, jobTitle: 'Kubernetes Engineer' };
		const vocab = skillVocabFromJobSpec(buildJobSpec(kubeJob), [
			'Kubernetes Engineer',
			'Northwind Labs'
		]);
		expect(vocab.join(' ')).toMatch(/kubernetes/i);
	});
});

describe('textLooksGrounded', () => {
	const claims = ['Acme Cloud', 'Platform Engineer', 'TypeScript', 'billing API'];

	it('accepts text that reuses allowlist phrases', () => {
		expect(textLooksGrounded('I used TypeScript at Acme Cloud on the billing API.', claims)).toBe(
			true
		);
	});

	it('rejects long invented claims with years when nothing matches', () => {
		expect(
			textLooksGrounded(
				'Led a confidential Mars colony program in 2019 with classified orbital metrics.',
				claims
			)
		).toBe(false);
	});

	it('rejects long text that only drops one allowlist name', () => {
		expect(
			textLooksGrounded(
				'At Acme Cloud I single-handedly invented cold fusion reactors and quantum teleportation hubs across seventeen galaxies with unprecedented classified yields.',
				claims
			)
		).toBe(false);
	});

	it('is permissive when allowlist is empty', () => {
		expect(textLooksGrounded('Anything goes without an allowlist.', [])).toBe(true);
	});

	it('accepts JD terms in a rewritten bullet when claims stay grounded', () => {
		const profileClaims = ['Acme Cloud', 'Platform Engineer', 'Implemented partner integrations'];
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		const bullet =
			'Implemented partner integrations in Spring Boot for Open Finance operators using Kafka, Kubernetes, and REST APIs across partner institutions.';
		expect(textLooksGrounded(bullet, profileClaims, vocab)).toBe(true);
		expect(textLooksGrounded(bullet, profileClaims, [])).toBe(false);
	});

	it('rejects an invented employer even when JD vocab is present', () => {
		const profileClaims = ['Acme Cloud', 'Platform Engineer', 'Implemented partner integrations'];
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		expect(
			textLooksGrounded(
				'Implemented partner integrations at Globex Industries using Spring Boot and Kafka.',
				profileClaims,
				vocab
			)
		).toBe(false);
	});

	it('rejects an invented metric even when JD vocab is present', () => {
		const profileClaims = ['Acme Cloud', 'Platform Engineer', 'Implemented partner integrations'];
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		expect(
			textLooksGrounded(
				'Implemented partner integrations in Spring Boot and cut checkout conversion 47%.',
				profileClaims,
				vocab
			)
		).toBe(false);
	});

	it('rejects a JobSpec-only skill sentence with no candidate-history snippet', () => {
		const profileClaims = ['Acme Cloud', 'Platform Engineer', 'Implemented partner integrations'];
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		const leak =
			'I am a certified Kubernetes administrator running Kafka clusters for this Backend Engineer role.';
		expect(
			textLooksGrounded(
				leak,
				[...profileClaims, 'Backend Engineer', 'kafka'],
				vocab,
				profileClaims,
				['Backend Engineer', 'Northwind Labs']
			)
		).toBe(false);
	});

	it('accepts a letter opening that only names the vacancy', () => {
		const profileClaims = ['Acme Cloud', 'Platform Engineer', 'Implemented partner integrations'];
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		const opening = 'I am writing to apply for the Backend Engineer role at Northwind Labs.';
		expect(
			textLooksGrounded(
				opening,
				[...profileClaims, 'Backend Engineer', 'Northwind Labs'],
				vocab,
				profileClaims,
				['Backend Engineer', 'Northwind Labs']
			)
		).toBe(true);
	});

	it('does not treat a short skill letter as covering Kubernetes', () => {
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		const leak =
			'I am a certified Kubernetes administrator running Kafka clusters for this Backend Engineer role.';
		expect(
			textLooksGrounded(
				leak,
				['C', 'R', 'Backend Engineer', 'kafka'],
				vocab,
				['C', 'R'],
				['Backend Engineer', 'Northwind Labs'],
				['C', 'R']
			)
		).toBe(false);
	});

	it('does not treat SQL as covered by PostgreSQL', () => {
		const vocab = ['SQL', 'Java'];
		expect(
			textLooksGrounded(
				'I led SQL and Java work for this Backend Engineer role.',
				['PostgreSQL', 'JavaScript', 'Backend Engineer'],
				vocab,
				['PostgreSQL', 'JavaScript'],
				['Backend Engineer'],
				['PostgreSQL', 'JavaScript']
			)
		).toBe(false);
	});

	it('does not let a vacancy title that contains the skill license it', () => {
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		const mixed =
			'I am a certified Kubernetes administrator applying for this Kubernetes Engineer role at Northwind Labs.';
		expect(
			textLooksGrounded(
				mixed,
				['Acme Cloud', 'Platform Engineer', 'Kubernetes Engineer', 'Northwind Labs'],
				vocab,
				['Acme Cloud', 'Platform Engineer'],
				['Kubernetes Engineer', 'Northwind Labs'],
				['Acme Cloud', 'Platform Engineer']
			)
		).toBe(false);
	});

	it('does not let an approved company fact that contains the skill license it', () => {
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		const mixed =
			'I am a certified Kubernetes administrator after reading that Northwind Labs runs Kubernetes.';
		const companyFact = 'Northwind Labs runs Kubernetes clusters for operators.';
		expect(
			textLooksGrounded(
				mixed,
				['Acme Cloud', companyFact, 'Backend Engineer'],
				vocab,
				['Acme Cloud', companyFact],
				['Backend Engineer', 'Northwind Labs'],
				['Acme Cloud']
			)
		).toBe(false);
	});

	it('does not treat a company-name keyword as an unsupported skill', () => {
		const vacancyTerms = ['Backend Engineer', 'Harbor Systems', 'Remote'];
		const history = ['Acme Cloud', 'TypeScript', 'billing API', 'SWE'];
		expect(
			textLooksGrounded(
				'At Acme Cloud I ship TypeScript systems on the billing API for Backend Engineer roles.',
				history,
				skillVocabFromJobSpec(buildJobSpec(harborJob), vacancyTerms),
				history,
				vacancyTerms,
				history
			)
		).toBe(true);
	});

	it('rejects a title and company taken from different history entries', () => {
		const profile = emptyProfile({
			experience: [
				{ id: 'e1', title: 'Platform Engineer', company: 'Acme Cloud', bullets: [] },
				{ id: 'e2', title: 'Software Engineer', company: 'Contoso Health', bullets: [] }
			]
		});
		const history = candidateHistory(profile);
		const claims = ['Platform Engineer', 'Acme Cloud', 'Software Engineer', 'Contoso Health'];
		expect(
			textLooksGrounded(
				'I was Software Engineer at Acme Cloud building internal tools.',
				claims,
				[],
				claims,
				['Backend Engineer', 'Northwind Labs'],
				claims,
				history
			)
		).toBe(false);
		expect(
			textLooksGrounded(
				'I was Platform Engineer at Acme Cloud building internal tools.',
				claims,
				[],
				claims,
				['Backend Engineer', 'Northwind Labs'],
				claims,
				history
			)
		).toBe(true);
	});

	describe('same-entry role + company parsing', () => {
		const profile = emptyProfile({
			experience: [
				{
					id: 'e1',
					title: 'Founder',
					company: 'Fabrikam',
					bullets: ['I built the first product.']
				},
				{ id: 'e2', title: 'Head of Platform', company: 'Fabrikam', bullets: [] },
				{ id: 'e3', title: 'CTO', company: 'Contoso Health', bullets: [] },
				{ id: 'e4', title: 'Gerente de Projetos', company: 'Fabrikam', bullets: [] },
				{ id: 'e5', title: 'Platform Engineer', company: 'Acme Cloud', bullets: [] },
				{ id: 'e6', title: 'Software Engineer', company: 'Contoso Health', bullets: [] },
				{ id: 'e7', title: 'Senior Software Engineer', company: 'Linden Soft', bullets: [] }
			]
		});
		const history = candidateHistory(profile);
		const claims = [
			'Founder',
			'Fabrikam',
			'Head of Platform',
			'CTO',
			'Contoso Health',
			'Gerente de Projetos',
			'Platform Engineer',
			'Acme Cloud',
			'Software Engineer',
			'Senior Software Engineer',
			'Linden Soft',
			'I built the first product.'
		];
		const vacancy = ['Backend Engineer', 'Northwind Labs'];

		function grounded(text: string): boolean {
			return textLooksGrounded(text, [...claims, ...vacancy], [], claims, vacancy, claims, history);
		}

		it('does not treat As/Como/Dear prefixes or of/de glues as a same-entry violation', () => {
			expect(grounded('As Founder at Fabrikam, I built the first product.')).toBe(true);
			expect(grounded('As CTO at Contoso Health I led operator APIs.')).toBe(true);
			expect(grounded('As Head of Platform at Fabrikam I shipped APIs.')).toBe(true);
			expect(grounded('Como Gerente de Projetos at Fabrikam I coordinated delivery.')).toBe(true);
			expect(grounded('I would love to join the Platform Team at Northwind Labs.')).toBe(true);
			expect(grounded('Dear Hiring Team at Northwind Labs,')).toBe(true);
		});

		it('still flags a title and company taken from different history entries', () => {
			expect(grounded('I was Software Engineer at Acme Cloud building internal tools.')).toBe(
				false
			);
			expect(grounded('As CTO at Acme Cloud I led operator APIs.')).toBe(false);
			expect(
				grounded('Fui Software Engineer na Acme Cloud construindo ferramentas internas.')
			).toBe(false);
			expect(grounded('Como Gerente de Projetos na Acme Cloud coordenei a entrega.')).toBe(false);
			expect(grounded('As Head of Platform na Contoso Health I shipped APIs.')).toBe(false);
		});

		it('flags an invented title at a real history company', () => {
			expect(grounded('As VP of Sales at Acme Cloud I led enterprise deals.')).toBe(false);
		});

		it('matches a company by its whole name, not a prefix, and allows Inc/Ltd suffixes', () => {
			expect(grounded('I was Software Engineer at Contoso building internal tools.')).toBe(false);
			expect(grounded('As Platform Engineer at Acme Cloud Inc I shipped APIs.')).toBe(true);
			expect(grounded('As Platform Engineer at Acme Cloud Ltd I shipped APIs.')).toBe(true);
		});

		it('does not treat a title contained in another title as the same role', () => {
			expect(grounded('I was Software Engineer at Linden Soft building internal tools.')).toBe(
				false
			);
			expect(
				grounded('I was Senior Software Engineer at Linden Soft building internal tools.')
			).toBe(true);
		});
	});

	it('keeps letter percentages with their named employers and supports accented names', () => {
		const profile = emptyProfile({
			experience: [
				{
					id: 'a',
					title: 'Analista',
					company: 'Oficina Azul',
					bullets: ['Reduziu devoluções em 15%.']
				},
				{ id: 'b', title: 'Analista', company: 'Pátio Norte', bullets: ['Reduziu atrasos em 42%.'] }
			]
		});
		const history = candidateHistory(profile);
		const claims = allowlistFromProfileFacts({ profile, approvedFacts: [] });
		const vacancy = ['Analista de Logística', 'Porto Cinza'];
		function grounded(text: string) {
			return textLooksGrounded(text, [...claims, ...vacancy], [], claims, vacancy, claims, history);
		}
		expect(grounded('Na Oficina Azul, reduzi atrasos em 42%.')).toBe(false);
		expect(grounded('No Pátio Norte, reduzi atrasos em 42%.')).toBe(true);
		expect(
			grounded('Na Oficina Azul, reduzi devoluções em 15%. No Pátio Norte, reduzi atrasos em 42%.')
		).toBe(true);
	});

	it('does not warn on skill, product, or team phrases at a real company', () => {
		const profile = emptyProfile({
			experience: [
				{
					id: 'e1',
					title: 'Senior Software Engineer',
					company: 'Acme Cloud',
					bullets: []
				}
			],
			skills: ['TypeScript', 'PostgreSQL']
		});
		const history = candidateHistory(profile);
		const claims = ['Senior Software Engineer', 'Acme Cloud', 'TypeScript', 'PostgreSQL'];
		const vacancy = ['Backend Engineer', 'Northwind Labs'];
		const ok = [
			'Construí APIs em TypeScript.',
			'Desenvolvi a Billing API em TypeScript.',
			'I built REST APIs at Acme Cloud.',
			'Trabalhei com TypeScript na Acme Cloud.',
			'Na Acme Cloud, construí a billing API em TypeScript.',
			'I joined the Payments Team at Acme Cloud'
		];
		for (const text of ok) {
			expect(
				textLooksGrounded(text, [...claims, ...vacancy], [], claims, vacancy, claims, history),
				text
			).toBe(true);
		}
		expect(
			textLooksGrounded(
				'As VP of Sales at Acme Cloud I led enterprise deals.',
				[...claims, ...vacancy],
				[],
				claims,
				vacancy,
				claims,
				history
			)
		).toBe(false);
	});

	it('grounds C# and F# as whole skill tokens', () => {
		const vocab = ['C#', 'F#'];
		expect(
			textLooksGrounded(
				'I used C# and F# in production services for this Backend Engineer role.',
				['C#', 'F#', 'Backend Engineer'],
				vocab,
				['C#', 'F#'],
				['Backend Engineer'],
				['C#', 'F#']
			)
		).toBe(true);
		expect(
			textLooksGrounded(
				'I used C# and F# in production services for this Backend Engineer role.',
				['Java', 'Backend Engineer'],
				vocab,
				['Java'],
				['Backend Engineer'],
				['Java']
			)
		).toBe(false);
	});

	it('treats profile Node as covering Node.js', () => {
		expect(
			textLooksGrounded(
				'I shipped Node.js services for this Backend Engineer role.',
				['Node', 'Backend Engineer'],
				['Node.js'],
				['Node'],
				['Backend Engineer'],
				['Node']
			)
		).toBe(true);
		expect(
			textLooksGrounded(
				'I shipped Node.js services for this Backend Engineer role.',
				['Java', 'Backend Engineer'],
				['Node.js'],
				['Java'],
				['Backend Engineer'],
				['Java']
			)
		).toBe(false);
	});
});

describe('keepDraftSectionsWhenUngrounded', () => {
	it('keeps the draft experience section instead of omitting an ungrounded rewrite', () => {
		const claims = ['Acme Cloud', 'Contoso Health', 'Implemented partner integrations'];
		const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
		const draft = [
			{
				id: 'experience',
				body: 'Platform Engineer · Acme Cloud\n- Implemented partner integrations\n\nEngineer · Contoso Health\n- Built REST APIs'
			},
			{ id: 'skills', body: 'TypeScript\nPostgreSQL' }
		];
		const llm = [
			{
				id: 'experience',
				body: 'Engineer · Globex Industries\n2014 – Present\n- Invented cold fusion reactors in Spring Boot'
			},
			{ id: 'skills', body: 'TypeScript and PostgreSQL for backend APIs' }
		];
		const merged = keepDraftSectionsWhenUngrounded(draft, llm, claims, vocab);
		const experience = merged.find((s) => s.id === 'experience');
		expect(experience?.source).toBe('draft');
		expect(experience?.body).toContain('Acme Cloud');
		expect(experience?.body).toContain('Contoso Health');
		expect(experience?.body).not.toContain('Globex');
		expect(merged.some((s) => s.id === 'experience')).toBe(true);
	});

	it('keeps draft experience when the LLM omits that section', () => {
		const claims = ['Acme Cloud', 'Contoso Health'];
		const draft = [
			{ id: 'experience', body: 'Engineer · Acme Cloud\nEngineer · Contoso Health' },
			{ id: 'skills', body: 'TypeScript' }
		];
		const llm = [{ id: 'skills', body: 'TypeScript' }];
		const merged = keepDraftSectionsWhenUngrounded(draft, llm, claims, []);
		expect(merged.find((s) => s.id === 'experience')?.body).toContain('Acme Cloud');
		expect(merged.find((s) => s.id === 'experience')?.source).toBe('draft');
	});
});

describe('keepDraftParagraphsWhenUngrounded', () => {
	it('substitutes the deterministic slot instead of dropping an ungrounded paragraph', () => {
		const claims = ['Acme Cloud', 'billing API'];
		const mixed = keepDraftParagraphsWhenUngrounded(
			[
				'At Acme Cloud I shipped the billing API using Spring Boot and Kafka.',
				'At Globex Industries I invented cold fusion reactors across seventeen galaxies in 2014.'
			],
			[
				'I am writing to apply for the Backend Engineer role at Northwind Labs.',
				'At Acme Cloud I shipped the billing API.'
			],
			claims,
			vocabAllowlistFromJobSpec(buildJobSpec(springJob))
		);
		expect(mixed[1]?.source).toBe('draft');
		expect(mixed[1]?.text).toContain('Acme Cloud');
		expect(mixed.some((p) => /Globex/.test(p.text))).toBe(false);
	});

	it('replaces a JobSpec-only paragraph with the draft slot', () => {
		const profileClaims = ['Acme Cloud', 'billing API'];
		const leak =
			'I am a certified Kubernetes administrator running Kafka clusters for this Backend Engineer role.';
		const mixed = keepDraftParagraphsWhenUngrounded(
			['At Acme Cloud I shipped the billing API.', leak],
			[
				'I am writing to apply for the Backend Engineer role at Northwind Labs.',
				'At Acme Cloud I shipped the billing API.'
			],
			[...profileClaims, 'Backend Engineer', 'kafka'],
			vocabAllowlistFromJobSpec(buildJobSpec(springJob)),
			profileClaims,
			['Backend Engineer', 'Northwind Labs']
		);
		expect(mixed[0]?.source).toBe('llm');
		expect(mixed[1]?.source).toBe('draft');
		expect(mixed.some((p) => /Kubernetes administrator/.test(p.text))).toBe(false);
	});
});

describe('stripUnsupportedJobSpecSentences', () => {
	const profileClaims = ['Acme Cloud', 'Implemented partner integrations', 'TypeScript'];
	const vocab = vocabAllowlistFromJobSpec(buildJobSpec(springJob));
	const vacancy = ['Backend Engineer', 'Northwind Labs'];

	it('drops only the job-only sentence from a mixed paragraph', () => {
		const grounded = 'At Acme Cloud I implemented partner integrations for internal operators.';
		const leak = 'Também lidero squads de Kubernetes.';
		const result = stripUnsupportedJobSpecSentences(
			[`${grounded} ${leak}`],
			profileClaims,
			vocab,
			vacancy
		);
		expect(result.paragraphs).toEqual([grounded]);
		expect(result.dropped.some((unit) => /kubernetes/i.test(unit))).toBe(true);
	});

	it('omits a paragraph that becomes empty', () => {
		const leak = 'Também lidero squads de Kubernetes.';
		const result = stripUnsupportedJobSpecSentences([leak], profileClaims, vocab, vacancy);
		expect(result.paragraphs).toEqual([]);
		expect(result.dropped).toEqual([leak]);
	});

	it('does not remove Node when Node.js is in the profile', () => {
		const sentence = 'At Acme Cloud I implemented partner integrations with Node for operators.';
		const result = stripUnsupportedJobSpecSentences(
			[sentence],
			[...profileClaims, 'Node.js'],
			vocab,
			vacancy
		);
		expect(result.paragraphs).toEqual([sentence]);
		expect(result.dropped).toEqual([]);
	});

	it('does not remove C when C is in skills', () => {
		const sentence = 'At Acme Cloud I implemented partner integrations in C for operators.';
		const result = stripUnsupportedJobSpecSentences(
			[sentence],
			[...profileClaims, 'C'],
			vocab,
			vacancy
		);
		expect(result.paragraphs).toEqual([sentence]);
		expect(result.dropped).toEqual([]);
	});

	it('drops JobSpec-only C and keeps C when the profile has it', () => {
		const sentence = 'At Acme Cloud I implemented partner integrations in C for operators.';
		const usedC = 'I used C.';
		const vocabWithC = ['C', 'TypeScript'];
		const dropped = stripUnsupportedJobSpecSentences(
			[`${sentence} ${usedC}`],
			profileClaims,
			vocabWithC,
			vacancy
		);
		expect(dropped.paragraphs.join('\n')).not.toMatch(/\bC\b/);
		expect(dropped.dropped.some((unit) => /\bC\b/.test(unit))).toBe(true);
		const kept = stripUnsupportedJobSpecSentences(
			[sentence],
			[...profileClaims, 'C'],
			vocabWithC,
			vacancy
		);
		expect(kept.paragraphs).toEqual([sentence]);
		expect(kept.dropped).toEqual([]);
	});

	it('does not treat C-level, C-suite, R&D, or go-to-market as JobSpec C/R', () => {
		const vocabWithCR = ['C', 'R', 'TypeScript'];
		const cLevel = 'At Acme Cloud I implemented partner integrations for C-level stakeholders.';
		const cSuite = 'At Acme Cloud I implemented partner integrations with C-suite operators.';
		const rnd = 'At Acme Cloud I implemented partner integrations for R&D operators.';
		const rndHtml = 'At Acme Cloud I implemented partner integrations for R&amp;D operators.';
		const gtm = 'At Acme Cloud I implemented partner integrations for go-to-market operators.';
		const usedC = 'I used C.';
		const kept = stripUnsupportedJobSpecSentences(
			[cLevel, cSuite, rnd, rndHtml, gtm],
			profileClaims,
			vocabWithCR,
			vacancy
		);
		expect(kept.paragraphs).toEqual([cLevel, cSuite, rnd, rndHtml, gtm]);
		expect(kept.dropped).toEqual([]);
		const dropped = stripUnsupportedJobSpecSentences([usedC], profileClaims, vocabWithCR, vacancy);
		expect(dropped.paragraphs).toEqual([]);
		expect(dropped.dropped).toEqual([usedC]);
	});
});

it.each([
	{
		first: 'Reduced deployment wait by 12% in staging.',
		second: 'Reduced billing latency by 35%.',
		proof: 'I reduced deployment wait by 12% in staging.',
		wrong: 'I reduced deployment wait by 35% in staging.',
		link: 'I reduced deployment wait by 12% in staging, which reduced billing latency by 35%.',
		broadened: 'I reduced deployment wait by 12%.'
	},
	{
		first: 'Reduzi o tempo de implantação em 12% em homologação.',
		second: 'Reduzi a latência de cobrança em 35%.',
		proof: 'Reduzi o tempo de implantação em 12% em homologação.',
		wrong: 'Reduzi o tempo de implantação em 35% em homologação.',
		link: 'Reduzi o tempo de implantação em 12% em homologação, o que reduziu a latência de cobrança em 35%.',
		broadened: 'Reduzi o tempo de implantação em 12%.'
	}
])(
	'keeps each approved metric in its source statement: $first',
	({ first, second, proof, wrong, link, broadened }) => {
		const sources = [first, second];
		const check = candidateQuantityCheck(sources, sources);
		expect(check(proof)).toBe(true);
		expect(check(wrong)).toBe(false);
		expect(check(link)).toBe(false);
		expect(check(broadened)).toBe(false);
		// Calls without reviewed context retain the old membership behavior.
		expect(candidateQuantityCheck(sources)(wrong)).toBe(true);
	}
);
