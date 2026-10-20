import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import {
	auditTailorSections,
	candidateHistory,
	historySupports,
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
});

describe('auditTailorSections', () => {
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
