import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import {
	auditTailorSections,
	candidateHistory,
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
