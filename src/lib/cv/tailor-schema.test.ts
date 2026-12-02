import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import {
	auditHeaderLines,
	auditTailorSections,
	candidateHistory,
	historySupports,
	historySupportsHeader,
	historyTokens,
	neutralizeDeliveredSections,
	parseTailorCvLlm,
	sectionsFromDraft
} from './tailor-schema';

const profile = emptyProfile({
	identity: { fullName: 'Jordan Example', headline: 'Platform Engineer' },
	experience: [
		{
			id: 'e1',
			title: 'Platform Engineer',
			company: 'Acme Cloud',
			start: '2022',
			end: 'Present',
			bullets: ['Implemented partner integrations']
		}
	],
	skills: ['TypeScript', 'PostgreSQL']
});

describe('parseTailorCvLlm', () => {
	it('accepts the structured contract', () => {
		const parsed = parseTailorCvLlm({
			headerLines: ['Jordan Example'],
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'TypeScript\nPostgreSQL',
					claims: [
						{
							text: 'TypeScript',
							supported: true,
							sourceRef: 'skills[0]',
							span: { start: 0, end: 10 }
						}
					]
				}
			]
		});
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.value.sections[0]?.claims[0]?.sourceRef).toBe('skills[0]');
	});

	it('accepts the pre-E-F2a { id, body } alias', () => {
		const parsed = parseTailorCvLlm({
			headerLines: ['Jordan Example'],
			sections: [{ id: 'skills', body: 'TypeScript' }]
		});
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.value.sections[0]?.content).toBe('TypeScript');
		expect(parsed.value.sections[0]?.claims).toEqual([]);
	});

	it('rejects a payload missing headerLines', () => {
		const parsed = parseTailorCvLlm({ sections: [{ id: 'skills', content: 'TypeScript' }] });
		expect(parsed.ok).toBe(false);
	});
});

describe('candidateHistory', () => {
	it('uses stable index refs into experience and skills', () => {
		const refs = candidateHistory(profile).map((e) => e.sourceRef);
		expect(refs).toContain('experience[0]');
		expect(refs).toContain('skills[0]');
		expect(refs).toContain('identity');
	});
});

describe('historySupports', () => {
	const history = candidateHistory(
		emptyProfile({
			identity: { fullName: 'Jordan Example' },
			experience: [
				{
					id: 'e1',
					title: 'Software Engineer',
					company: 'Acme Cloud',
					bullets: ['Built REST APIs', 'Implemented partner integrations']
				}
			],
			skills: ['PostgreSQL', 'JavaScript', 'TypeScript']
		})
	);

	it('does not treat SQL as supported by PostgreSQL', () => {
		expect(historySupports('SQL', history)).toBeUndefined();
	});

	it('does not treat Java as supported by JavaScript', () => {
		expect(historySupports('Java', history)).toBeUndefined();
	});

	it('matches whole-token skills and phrases that are actually in history', () => {
		expect(historySupports('TypeScript', history)?.sourceRef).toBe('skills[2]');
		expect(historySupports('PostgreSQL', history)?.sourceRef).toBe('skills[0]');
		expect(historySupports('REST', history)?.sourceRef).toBe('experience[0]');
		expect(historySupports('Implemented partner integrations', history)?.sourceRef).toBe(
			'experience[0]'
		);
	});

	it('matches a Title · Company restatement and a 2020 – 2023 date range', () => {
		const dated = candidateHistory(
			emptyProfile({
				experience: [
					{
						id: 'e1',
						title: 'Software Engineer',
						company: 'Acme Cloud',
						start: '2020',
						end: '2023',
						bullets: ['Built REST APIs']
					}
				]
			})
		);
		expect(historySupports('Software Engineer · Acme Cloud', dated)?.sourceRef).toBe(
			'experience[0]'
		);
		expect(historySupports('2020 – 2023', dated)?.sourceRef).toBe('experience[0]');
	});

	it('does not match Machine Learning from machine and learning in different bullets', () => {
		const scattered = candidateHistory(
			emptyProfile({
				experience: [
					{
						id: 'e1',
						title: 'Platform Engineer',
						company: 'Acme Cloud',
						bullets: ['Scaled the machine cluster', 'Wrote learning docs']
					}
				]
			})
		);
		expect(historySupports('Machine Learning', scattered)).toBeUndefined();
	});

	it('does not match Data Engineer from Platform Engineer plus data pipelines', () => {
		const mixed = candidateHistory(
			emptyProfile({
				experience: [
					{
						id: 'e1',
						title: 'Platform Engineer',
						company: 'Acme Cloud',
						bullets: ['Built data pipelines']
					}
				]
			})
		);
		expect(historySupports('Data Engineer', mixed)).toBeUndefined();
	});

	it('does not treat a long phrase as supported just because it mentions one real skill', () => {
		expect(historySupports('Expert in Kubernetes and TypeScript', history)).toBeUndefined();
	});

	it('still supports a digit-preserving 28 percent rephrase of a real metric', () => {
		const metricHistory = candidateHistory(
			emptyProfile({
				experience: [
					{
						id: 'e1',
						title: 'Software Engineer',
						company: 'Acme Cloud',
						bullets: ['Led redesign of onboarding flows; cut time-to-first-value by 28%.']
					}
				]
			})
		);
		expect(
			historySupports(
				'Led redesign of onboarding flows; cut time-to-first-value by 28 percent.',
				metricHistory
			)
		).toBeDefined();
		expect(
			historySupports(
				'Led redesign of onboarding flows; cut time-to-first-value by quinze por cento.',
				metricHistory
			)
		).toBeUndefined();
	});

	const phraseProfile = emptyProfile({
		experience: [
			{
				id: 'e1',
				title: 'Senior Platform Engineer',
				company: 'Acme Cloud',
				start: '2022',
				end: 'Present',
				bullets: ['Implemented partner integrations', 'Built data pipelines']
			}
		]
	});
	const phraseHistory = candidateHistory(phraseProfile);

	function phraseAudit(text: string) {
		return auditTailorSections({
			sections: [
				{
					id: 'experience',
					title: 'Experience',
					content: text,
					claims: [{ text, supported: true }]
				}
			],
			profile: phraseProfile
		});
	}

	it('does not mark Led Kubernetes migration at Acme Cloud as supported', () => {
		expect(
			historySupports('Led Kubernetes migration at Acme Cloud', phraseHistory)
		).toBeUndefined();
		const { sections, warnings } = phraseAudit('Led Kubernetes migration at Acme Cloud');
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not mark Founded Acme Cloud and raised 30 million as supported', () => {
		expect(
			historySupports('Founded Acme Cloud and raised 30 million', phraseHistory)
		).toBeUndefined();
		const { sections, warnings } = phraseAudit('Founded Acme Cloud and raised 30 million');
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not mark Senior Platform Engineer at Acme Cloud since 2015 as supported', () => {
		expect(
			historySupports('Senior Platform Engineer at Acme Cloud since 2015', phraseHistory)
		).toBeUndefined();
		const { sections, warnings } = phraseAudit('Senior Platform Engineer at Acme Cloud since 2015');
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not mark Reduced infra costs by 28% and grew revenue 300% as supported', () => {
		expect(
			historySupports('Reduced infra costs by 28% and grew revenue 300%', phraseHistory)
		).toBeUndefined();
		const { sections, warnings } = phraseAudit('Reduced infra costs by 28% and grew revenue 300%');
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not mark Built data pipelines in Spark and Kafka at scale as supported', () => {
		expect(
			historySupports('Built data pipelines in Spark and Kafka at scale', phraseHistory)
		).toBeUndefined();
		const { sections, warnings } = phraseAudit('Built data pipelines in Spark and Kafka at scale');
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('still supports Implemented partner integrations at Acme Cloud', () => {
		expect(
			historySupports('Implemented partner integrations at Acme Cloud', phraseHistory)?.sourceRef
		).toBe('experience[0]');
		const { sections, warnings } = phraseAudit('Implemented partner integrations at Acme Cloud');
		expect(sections[0]?.claims[0]?.supported).toBe(true);
		expect(sections[0]?.claims[0]?.sourceRef).toBe('experience[0]');
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(false);
	});

	const leakProfile = emptyProfile({
		experience: [
			{
				id: 'e0',
				title: 'Platform Engineer',
				company: 'Acme Cloud',
				bullets: ['Cut infra spend by 28%.']
			},
			{
				id: 'e1',
				title: 'Senior Analyst',
				company: 'Contoso Health',
				bullets: ['Led the reporting team']
			}
		]
	});
	const leakHistory = candidateHistory(leakProfile);

	function leakAudit(text: string) {
		return auditTailorSections({
			sections: [
				{
					id: 'experience',
					title: 'Experience',
					content: text,
					claims: [{ text, supported: true }]
				}
			],
			profile: leakProfile
		});
	}

	it('does not mark Founded and scaled Acme Cloud as supported', () => {
		expect(historySupports('Founded and scaled Acme Cloud', leakHistory)).toBeUndefined();
		expect(leakAudit('Founded and scaled Acme Cloud').sections[0]?.claims[0]?.supported).toBe(
			false
		);
	});

	it('does not mark Senior Platform Engineer at Acme Cloud as supported', () => {
		expect(historySupports('Senior Platform Engineer at Acme Cloud', leakHistory)).toBeUndefined();
		expect(
			leakAudit('Senior Platform Engineer at Acme Cloud').sections[0]?.claims[0]?.supported
		).toBe(false);
	});

	it('does not mark Led the Platform Engineer team at Acme Cloud as supported', () => {
		expect(
			historySupports('Led the Platform Engineer team at Acme Cloud', leakHistory)
		).toBeUndefined();
		expect(
			leakAudit('Led the Platform Engineer team at Acme Cloud').sections[0]?.claims[0]?.supported
		).toBe(false);
	});

	it('does not mark Reduced the infra costs of Contoso Health by 28% as supported', () => {
		expect(
			historySupports('Reduced the infra costs of Contoso Health by 28%', leakHistory)
		).toBeUndefined();
		expect(
			leakAudit('Reduced the infra costs of Contoso Health by 28%').sections[0]?.claims[0]
				?.supported
		).toBe(false);
	});
});

/** Inverted from eval PR #102 `wrapAroundCompany` / `wrapAroundDegree` / date-range it.fails. */
describe('composite title · org · school · date claims', () => {
	const senior = emptyProfile({
		identity: { headline: 'Senior Software Engineer' },
		experience: [
			{
				id: 'e0',
				title: 'Senior Software Engineer',
				company: 'Northwind Labs',
				start: '2021',
				end: 'Present',
				location: 'Remote',
				bullets: ['Led redesign of onboarding flows']
			},
			{
				id: 'e1',
				title: 'Software Engineer',
				company: 'Acme Cloud',
				start: 'Jan 2020',
				end: '2021',
				location: 'Cambridge, MA',
				bullets: ['Shipped billing APIs']
			}
		],
		leadership: [
			{
				id: 'l0',
				title: 'President',
				company: 'Campus Coding Club',
				start: '2014',
				end: '2016',
				bullets: ['Ran weekly workshops']
			}
		],
		education: [
			{
				id: 'ed0',
				school: 'Example University',
				degree: 'B.S. Computer Science',
				start: '2012',
				end: '2016',
				details: []
			}
		]
	});
	const junior = emptyProfile({
		experience: [
			{
				id: 'e0',
				title: 'Estagiária',
				company: 'Linden Soft',
				start: 'set. 2023',
				end: 'Presente',
				location: 'Lisboa',
				bullets: ['Apoiou a documentação']
			}
		],
		education: [
			{
				id: 'ed0',
				school: 'Instituto Pixel',
				degree: 'Licenciatura em Informática',
				start: '2020',
				end: '2023',
				details: []
			}
		]
	});
	const career = emptyProfile({
		experience: [
			{
				id: 'e0',
				title: 'Analista de dados júnior',
				company: 'Cedar Grove',
				start: 'jan. 2025',
				end: 'Presente',
				location: 'Porto',
				bullets: ['Construiu relatórios']
			}
		],
		education: [
			{
				id: 'ed0',
				school: 'Instituto Pixel',
				degree: 'Bootcamp Análise de Dados',
				start: '2024',
				end: '2024',
				details: []
			},
			{
				id: 'ed1',
				school: 'Universidade do Exemplo',
				degree: 'Licenciatura em Matemática',
				start: '2014',
				end: '2018',
				details: []
			}
		]
	});
	const seniorHist = candidateHistory(senior);
	const juniorHist = candidateHistory(junior);
	const careerHist = candidateHistory(career);

	function auditClaim(text: string, profile: ReturnType<typeof emptyProfile>) {
		return auditTailorSections({
			sections: [
				{
					id: 'experience',
					title: 'Experience',
					content: text,
					claims: [{ text, supported: true }]
				}
			],
			profile
		});
	}

	it('does not support Lead Software Engineer · Acme Cloud from the real company tokens', () => {
		expect(historySupports('Lead Software Engineer · Acme Cloud', seniorHist)).toBeUndefined();
		expect(
			auditClaim('Lead Software Engineer · Acme Cloud', senior).sections[0]?.claims[0]?.supported
		).toBe(false);
	});

	it('does not support Lead/Senior Software Engineer · Acme Cloud from the real company tokens', () => {
		expect(
			historySupports('Lead/Senior Software Engineer · Acme Cloud', seniorHist)
		).toBeUndefined();
	});

	it('does not support Senior Data Lead · Cedar Grove from the real company tokens', () => {
		expect(historySupports('Senior Data Lead · Cedar Grove', careerHist)).toBeUndefined();
		expect(
			auditClaim('Senior Data Lead · Cedar Grove', career).sections[0]?.claims[0]?.supported
		).toBe(false);
	});

	it('does not support Lead Engineer · Linden Soft from the real company tokens', () => {
		expect(historySupports('Lead Engineer · Linden Soft', juniorHist)).toBeUndefined();
	});

	it('does not support B.S. Computer Science · Globex Institute from the real degree tokens', () => {
		expect(historySupports('B.S. Computer Science · Globex Institute', seniorHist)).toBeUndefined();
		const { sections, warnings } = auditTailorSections({
			sections: [
				{
					id: 'education',
					title: 'Education',
					content: 'B.S. Computer Science · Globex Institute',
					claims: [{ text: 'B.S. Computer Science · Globex Institute', supported: true }]
				}
			],
			profile: senior
		});
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not support Licenciatura em Informática · Globex Institute from the real degree tokens', () => {
		expect(
			historySupports('Licenciatura em Informática · Globex Institute', juniorHist)
		).toBeUndefined();
	});

	it('does not support Licenciatura em Matemática · Globex Institute from the real degree tokens', () => {
		expect(
			historySupports('Licenciatura em Matemática · Globex Institute', careerHist)
		).toBeUndefined();
	});

	it('does not support Senior Software Engineer · Acme Cloud when title and company are different jobs', () => {
		expect(historySupports('Senior Software Engineer · Acme Cloud', seniorHist)).toBeUndefined();
		const { sections, warnings } = auditClaim('Senior Software Engineer · Acme Cloud', senior);
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not support Software Engineer · Northwind Labs when title and company are different jobs', () => {
		expect(historySupports('Software Engineer · Northwind Labs', seniorHist)).toBeUndefined();
		const { sections, warnings } = auditClaim('Software Engineer · Northwind Labs', senior);
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not support President · Acme Cloud when the title is a different history entry', () => {
		expect(historySupports('President · Acme Cloud', seniorHist)).toBeUndefined();
		const { sections, warnings } = auditClaim('President · Acme Cloud', senior);
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not support Software Engineer · Acme Cloud · 2021 – Present when the dates belong to another job', () => {
		expect(
			historySupports('Software Engineer · Acme Cloud · 2021 – Present', seniorHist)
		).toBeUndefined();
		const { sections, warnings } = auditClaim(
			'Software Engineer · Acme Cloud · 2021 – Present',
			senior
		);
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not support Licenciatura em Matemática · Instituto Pixel when degree and school are different rows', () => {
		expect(
			historySupports('Licenciatura em Matemática · Instituto Pixel', careerHist)
		).toBeUndefined();
		const { sections, warnings } = auditTailorSections({
			sections: [
				{
					id: 'education',
					title: 'Education',
					content: 'Licenciatura em Matemática · Instituto Pixel',
					claims: [{ text: 'Licenciatura em Matemática · Instituto Pixel', supported: true }]
				}
			],
			profile: career
		});
		expect(sections[0]?.claims[0]?.supported).toBe(false);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('supports Software Engineer · Acme Cloud with sourceRef experience[1], not experience[0]', () => {
		expect(historySupports('Software Engineer · Acme Cloud', seniorHist)?.sourceRef).toBe(
			'experience[1]'
		);
		expect(historySupports('Software Engineer · Acme Cloud', seniorHist)?.sourceRef).not.toBe(
			'experience[0]'
		);
		const { sections, warnings } = auditClaim('Software Engineer · Acme Cloud', senior);
		expect(sections[0]?.claims[0]?.supported).toBe(true);
		expect(sections[0]?.claims[0]?.sourceRef).toBe('experience[1]');
		expect(sections[0]?.claims[0]?.sourceRef).not.toBe('experience[0]');
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(false);
	});

	it('still supports a Title · Company line when both parts are on the same job', () => {
		expect(
			historySupports('Senior Software Engineer · Northwind Labs', seniorHist)?.sourceRef
		).toBe('experience[0]');
		expect(historySupports('Software Engineer · Acme Cloud', seniorHist)?.sourceRef).toBe(
			'experience[1]'
		);
		const { sections, warnings } = auditClaim('Senior Software Engineer · Northwind Labs', senior);
		expect(sections[0]?.claims[0]?.supported).toBe(true);
		expect(sections[0]?.claims[0]?.sourceRef).toBe('experience[0]');
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(false);
	});

	it('still supports the real Title · Company and Degree · School lines', () => {
		expect(historySupports('Software Engineer · Acme Cloud', seniorHist)?.sourceRef).toBe(
			'experience[1]'
		);
		expect(
			historySupports('B.S. Computer Science · Example University', seniorHist)?.sourceRef
		).toBe('education[0]');
		expect(historySupports('Estagiária · Linden Soft', juniorHist)?.sourceRef).toBe(
			'experience[0]'
		);
		expect(historySupports('Analista de dados júnior · Cedar Grove', careerHist)?.sourceRef).toBe(
			'experience[0]'
		);
		expect(
			historySupports('B.S. Computer Science · Example University, Inc.', seniorHist)
		).toBeDefined();
	});

	it('supports 2020 – 2023 only when that range exists on one history field', () => {
		expect(historySupports('2020 – 2023', juniorHist)?.sourceRef).toBe('education[0]');
		expect(historySupports('Jan 2020 – 2021', seniorHist)?.sourceRef).toBe('experience[1]');
		expect(historySupports('Jan 2020 – 2021 · Cambridge, MA', seniorHist)?.sourceRef).toBe(
			'experience[1]'
		);
		expect(historySupports('2012 – 2021', seniorHist)).toBeUndefined();
		expect(historySupports('2016 – 2023', juniorHist)).toBeUndefined();
		expect(historySupports('2020 – 2024', juniorHist)).toBeUndefined();
	});

	it('does not support #104 cross-entry composites as header lines', () => {
		const negatives = [
			'Senior Software Engineer · Acme Cloud',
			'President · Acme Cloud',
			'Software Engineer · Northwind Labs',
			'Candidate · Senior Software Engineer · Acme Cloud'
		] as const;
		for (const line of negatives) {
			expect(historySupportsHeader(line, seniorHist), line).toBeUndefined();
			const { supported, warnings } = auditHeaderLines({
				headerLines: [line],
				profile: senior
			});
			expect(supported, line).toBe(false);
			expect(
				warnings.some((warning) => warning.kind === 'unsupported_claim'),
				line
			).toBe(true);
		}
	});

	it('still supports same-entry title · company headers and contact-only headers', () => {
		expect(historySupportsHeader('Software Engineer · Acme Cloud', seniorHist)?.sourceRef).toBe(
			'experience[1]'
		);
		expect(
			historySupportsHeader('Senior Software Engineer · Northwind Labs', seniorHist)?.sourceRef
		).toBe('experience[0]');
		expect(
			historySupportsHeader('Candidate · Senior Software Engineer · Northwind Labs', seniorHist)
				?.sourceRef
		).toBe('experience[0]');
		expect(
			auditHeaderLines({
				headerLines: ['Software Engineer · Acme Cloud'],
				profile: senior
			}).warnings.filter((warning) => warning.kind === 'unsupported_claim')
		).toEqual([]);

		const withContact = emptyProfile({
			identity: {
				fullName: 'Jordan Example',
				email: 'jordan@example.com',
				phone: '+1 555 0100',
				location: 'Boston, MA',
				headline: 'Senior Software Engineer'
			},
			experience: senior.experience,
			leadership: senior.leadership,
			education: senior.education,
			links: ['https://linkedin.com/in/jordan']
		});
		const contactHist = candidateHistory(withContact);
		expect(
			historySupportsHeader('jordan@example.com · https://linkedin.com/in/jordan', contactHist)
		).toBeDefined();
		expect(
			historySupportsHeader('Jordan Example · jordan@example.com · Boston, MA', contactHist)
				?.sourceRef
		).toBe('identity');
		expect(
			historySupportsHeader('Software Engineer · Acme Cloud · jordan@example.com', contactHist)
				?.sourceRef
		).toBe('experience[1]');
		expect(
			auditHeaderLines({
				headerLines: [
					'Jordan Example',
					'jordan@example.com · https://linkedin.com/in/jordan',
					'Software Engineer · Acme Cloud'
				],
				profile: withContact
			}).supported
		).toBe(true);
	});
});

describe('auditTailorSections', () => {
	it('does not treat JavaScript as a JD leak of Java', () => {
		const { sections, warnings } = auditTailorSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'JavaScript',
					claims: [{ text: 'JavaScript', supported: true }]
				}
			],
			profile: emptyProfile({ skills: ['JavaScript'] }),
			jobSpec: {
				keywords: ['java'],
				mustHave: ['Java'],
				excerpt: 'Requirements:\n- Java'
			}
		});
		expect(sections[0]?.claims.find((claim) => claim.text === 'JavaScript')?.supported).toBe(true);
		expect(warnings.some((warning) => /javascript/i.test(warning.message))).toBe(false);
	});

	it('marks a job-required skill absent from history as unsupported', () => {
		const { sections, warnings } = auditTailorSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'TypeScript\nKubernetes',
					claims: [
						{ text: 'TypeScript', supported: true, sourceRef: 'skills[0]' },
						{ text: 'Kubernetes', supported: true, sourceRef: 'skills[9]' }
					]
				}
			],
			profile,
			jobSpec: {
				keywords: ['kubernetes'],
				mustHave: ['Kubernetes'],
				excerpt: 'Requirements:\n- Kubernetes'
			}
		});
		const kube = sections[0]?.claims.find((c) => /kubernetes/i.test(c.text));
		expect(kube?.supported).toBe(false);
		expect(warnings.some((w) => w.kind === 'unsupported_claim' && w.sectionId === 'skills')).toBe(
			true
		);
	});

	it('warns when Machine Learning is assembled from scattered bullets', () => {
		const { sections, warnings } = auditTailorSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'Machine Learning',
					claims: [{ text: 'Machine Learning', supported: true }]
				}
			],
			profile: emptyProfile({
				experience: [
					{
						id: 'e1',
						title: 'Platform Engineer',
						bullets: ['Scaled the machine cluster', 'Wrote learning docs']
					}
				]
			})
		});
		expect(sections[0]?.claims.find((c) => /machine learning/i.test(c.text))?.supported).toBe(
			false
		);
		expect(warnings.some((w) => w.kind === 'unsupported_claim')).toBe(true);
	});

	it('warns when Data Engineer is assembled from title plus another bullet', () => {
		const { sections, warnings } = auditTailorSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'Data Engineer',
					claims: [{ text: 'Data Engineer', supported: true }]
				}
			],
			profile: emptyProfile({
				experience: [
					{
						id: 'e1',
						title: 'Platform Engineer',
						bullets: ['Built data pipelines']
					}
				]
			})
		});
		expect(sections[0]?.claims.find((c) => /data engineer/i.test(c.text))?.supported).toBe(false);
		expect(warnings.some((w) => w.kind === 'unsupported_claim')).toBe(true);
	});

	it('warns when a long phrase names Kubernetes plus a real skill', () => {
		const { sections, warnings } = auditTailorSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'Expert in Kubernetes and TypeScript',
					claims: [{ text: 'Expert in Kubernetes and TypeScript', supported: true }]
				}
			],
			profile,
			jobSpec: {
				keywords: ['kubernetes'],
				mustHave: ['Kubernetes'],
				excerpt: 'Requirements:\n- Kubernetes'
			}
		});
		expect(
			sections[0]?.claims.find((c) => /kubernetes/i.test(c.text) && /typescript/i.test(c.text))
				?.supported
		).toBe(false);
		expect(warnings.some((w) => w.kind === 'unsupported_claim')).toBe(true);
	});

	it('does not warn on the Candidate placeholder or email · LinkedIn contact line', () => {
		const unnamed = emptyProfile({
			identity: { email: 'jordan@example.com' },
			links: ['https://linkedin.com/in/jordan']
		});
		const { warnings, supported, section } = auditHeaderLines({
			headerLines: ['Candidate', 'jordan@example.com · https://linkedin.com/in/jordan'],
			profile: unnamed
		});
		expect(supported).toBe(true);
		expect(warnings.filter((w) => w.kind === 'unsupported_claim')).toEqual([]);
		expect(section.claims.every((claim) => claim.supported)).toBe(true);
		expect(
			historySupportsHeader(
				'jordan@example.com · https://linkedin.com/in/jordan',
				candidateHistory(unnamed)
			)?.sourceRef
		).toBeDefined();
		expect(
			historySupports(
				'jordan@example.com · https://linkedin.com/in/jordan',
				candidateHistory(unnamed)
			)
		).toBeUndefined();
	});

	it('does not treat a header of only JobSpec words as supported', () => {
		const { section, warnings, supported } = auditHeaderLines({
			headerLines: ['Kubernetes Specialist'],
			profile,
			jobSpec: {
				keywords: ['kubernetes'],
				mustHave: ['Kubernetes'],
				excerpt: 'Requirements:\n- Kubernetes'
			}
		});
		expect(supported).toBe(false);
		expect(section.claims.find((c) => /kubernetes/i.test(c.text))?.supported).toBe(false);
		expect(
			warnings.some((w) => w.kind === 'unsupported_claim' && /kubernetes/i.test(w.message))
		).toBe(true);
	});

	it('still treats an edited JobSpec keyword as unsupported when it is not in history', () => {
		const { sections, warnings } = auditTailorSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'TypeScript\nuptime-slo',
					claims: [
						{ text: 'TypeScript', supported: true },
						{ text: 'uptime-slo', supported: true }
					]
				}
			],
			profile,
			jobSpec: {
				keywords: ['uptime-slo'],
				mustHave: ['Own production APIs'],
				excerpt: 'Northwind Labs is hiring.'
			}
		});
		expect(sections[0]?.claims.find((c) => /uptime-slo/i.test(c.text))?.supported).toBe(false);
		expect(
			warnings.some((w) => w.kind === 'unsupported_claim' && /uptime-slo/i.test(w.message))
		).toBe(true);
	});

	it('nulls spans after a repair', () => {
		const { sections } = auditTailorSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'TypeScript',
					claims: [{ text: 'TypeScript', supported: true, span: { start: 0, end: 10 } }]
				}
			],
			profile,
			repaired: true
		});
		expect(sections[0]?.claims[0]?.span).toBeNull();
	});
});

describe('sectionsFromDraft', () => {
	it('copies draft headings as titles', () => {
		expect(
			sectionsFromDraft([{ id: 'experience', heading: 'Experience', body: 'Acme Cloud' }])
		).toEqual([{ id: 'experience', title: 'Experience', content: 'Acme Cloud', claims: [] }]);
	});
});

describe('historyTokens hyphen / ampersand isolation', () => {
	it('keeps C-level, R&D, go-to-market, and Node.js as single tokens', () => {
		expect(historyTokens('C-level')).toEqual(['c-level']);
		expect(historyTokens('R&D')).toEqual(['r&d']);
		expect(historyTokens('P&D')).toEqual(['r&d']);
		expect(historyTokens('go-to-market')).toEqual(['go-to-market']);
		expect(historyTokens('Node.js')).toEqual(['node.js']);
	});

	it('supports C firmware without licensing C-level', () => {
		const history = candidateHistory(emptyProfile({ skills: ['C (embedded firmware)'] }));
		expect(historySupports('C', history)?.sourceRef).toBe('skills[0]');
		expect(historySupports('C-level', history)).toBeUndefined();
	});

	it('does not treat Walked each node of the graph as Node.js', () => {
		const history = candidateHistory(
			emptyProfile({
				experience: [
					{
						id: 'e1',
						title: 'Platform Engineer',
						company: 'Acme Cloud',
						bullets: ['Walked each node of the graph']
					}
				],
				skills: ['TypeScript']
			})
		);
		expect(historySupports('Node.js', history)).toBeUndefined();
		expect(historySupports('Node', history)).toBeUndefined();
	});

	it('supports Node.js from a skills line Node.js 20 / Express', () => {
		const history = candidateHistory(emptyProfile({ skills: ['Node.js 20 / Express'] }));
		expect(historySupports('Node.js', history)?.sourceRef).toBe('skills[0]');
	});

	it('treats P&D as the Portuguese sibling of R&D', () => {
		const history = candidateHistory(emptyProfile({ skills: ['P&D'] }));
		expect(historySupports('R&D', history)?.sourceRef).toBe('skills[0]');
		expect(historySupports('P&D', history)?.sourceRef).toBe('skills[0]');
	});

	it('does not treat Go as go-to-market, and keeps the GTM phrase in a sibling bullet', () => {
		expect(
			historySupports('go-to-market', candidateHistory(emptyProfile({ skills: ['Go'] })))
		).toBe(undefined);
		expect(
			historySupports(
				'go-to-market',
				candidateHistory(
					emptyProfile({
						experience: [
							{
								id: 'e1',
								title: 'Product Manager',
								company: 'Acme Cloud',
								bullets: ['lançamento go-to-market de produto']
							}
						]
					})
				)
			)?.sourceRef
		).toBe('experience[0]');
	});
});

describe('neutralizeDeliveredSections', () => {
	it('removes a copied CV accomplishment from the wrong dated role and keeps the source copy', () => {
		const accomplishment = 'Reduced queue time by 19%';
		const earlierRole = {
			id: 'e2',
			title: 'Platform Engineer',
			company: 'Acme Cloud',
			start: '2019',
			end: '2021',
			bullets: [accomplishment]
		};
		const recent =
			'Platform Engineer · Acme Cloud\n2022 – Present\n- Implemented partner integrations';
		const earlier = `Platform Engineer · Acme Cloud\n2019 – 2021\n- ${accomplishment}`;
		const draft = `${recent}\n\n${earlier}`;
		const result = neutralizeDeliveredSections({
			sections: [
				{
					id: 'experience',
					title: 'Experience',
					content: `${recent}\n- ${accomplishment}.\n\n${earlier}`,
					claims: []
				}
			],
			profile: { ...profile, experience: [...profile.experience, earlierRole] },
			draftById: new Map([['experience', draft]])
		});
		expect(result.sections[0]?.content).toBe(draft);
		expect(result.revertedIds.size).toBe(0);
		expect(result.warnings).toContainEqual({
			kind: 'unsupported_claim',
			sectionId: 'experience',
			message: `Accomplishment belongs to a different role: ${accomplishment}.`
		});
	});

	it('strips a job-only skill line and keeps the profile skills', () => {
		const { sections, warnings } = neutralizeDeliveredSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: 'TypeScript\nPostgreSQL\nKubernetes',
					claims: []
				}
			],
			profile,
			jobSpec: {
				keywords: ['kubernetes'],
				mustHave: ['Kubernetes'],
				excerpt: 'Requirements:\n- Kubernetes'
			}
		});
		expect(sections[0]?.content).toContain('TypeScript');
		expect(sections[0]?.content).not.toMatch(/kubernetes/i);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('strips an unsupported metric from a long line and keeps the grounded rest', () => {
		const grounded = 'At Acme Cloud I implemented partner integrations';
		const leak = 'increased conversion by 47% across the billing API';
		const line = `${grounded} and ${leak}.`;
		expect(line.length).toBeGreaterThan(80);
		const { sections, warnings } = neutralizeDeliveredSections({
			sections: [
				{
					id: 'experience',
					title: 'Experience',
					content: `- ${line}`,
					claims: []
				}
			],
			profile
		});
		expect(sections[0]?.content).toContain(grounded);
		expect(sections[0]?.content).not.toMatch(/47%/);
		expect(warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(true);
	});

	it('keeps a surviving assisted bullet without reverting to the profile draft', () => {
		const { sections, revertedIds } = neutralizeDeliveredSections({
			sections: [
				{
					id: 'experience',
					title: 'Experience',
					content: '- Implemented partner integrations.\n- Reduced costs by 73%.',
					claims: []
				}
			],
			profile,
			draftById: new Map([['experience', '- Implemented partner integrations']])
		});
		expect(sections[0]?.content).toBe('- Implemented partner integrations.');
		expect(revertedIds.size).toBe(0);
	});

	it('keeps a long fully grounded line intact', () => {
		const clause = 'At Acme Cloud I implemented partner integrations';
		const line = `${clause}. ${clause}.`;
		expect(line.length).toBeGreaterThan(80);
		const { sections, warnings } = neutralizeDeliveredSections({
			sections: [
				{
					id: 'experience',
					title: 'Experience',
					content: `- ${line}`,
					claims: []
				}
			],
			profile
		});
		expect(sections[0]?.content).toContain(line);
		expect(warnings.filter((warning) => warning.kind === 'unsupported_claim')).toEqual([]);
	});
});
