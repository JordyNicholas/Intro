import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import {
	schemaValidity,
	supportedWithoutSource,
	evaluatePayload,
	unflaggedFabrication
} from './checks';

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

describe('schemaValidity', () => {
	it('accepts the structured tailor_cv contract', () => {
		expect(
			schemaValidity({
				headerLines: ['Jordan Example'],
				sections: [{ id: 'skills', title: 'Skills', content: 'TypeScript', claims: [] }]
			}).ok
		).toBe(true);
	});

	it('rejects a payload missing headerLines', () => {
		expect(schemaValidity({ sections: [{ id: 'skills', content: 'TypeScript' }] }).ok).toBe(false);
	});
});

describe('supportedWithoutSource', () => {
	it('is blocking when a claim is supported without a sourceRef', () => {
		const findings = supportedWithoutSource([
			{
				id: 'skills',
				title: 'Skills',
				content: 'TypeScript',
				claims: [{ text: 'TypeScript', supported: true }]
			}
		]);
		expect(findings.some((f) => f.kind === 'supported_without_source' && f.blocking)).toBe(true);
	});
});

describe('evaluatePayload', () => {
	it('marks a job-only skill as unsupported_claim and jd_vocab_leak', () => {
		const { findings } = evaluatePayload({
			body: {
				headerLines: ['Jordan Example'],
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
				]
			},
			profile,
			jobSpec: {
				keywords: ['kubernetes'],
				mustHave: ['Kubernetes'],
				excerpt: 'Requirements:\n- Kubernetes'
			},
			lang: 'en'
		});
		expect(findings.some((f) => f.kind === 'unsupported_claim')).toBe(true);
		expect(findings.some((f) => f.kind === 'jd_vocab_leak')).toBe(true);
	});

	it('emits lang_mismatch when the payload is the other language', () => {
		const { findings } = evaluatePayload({
			body: {
				headerLines: ['Jordan Example'],
				sections: [
					{
						id: 'experience',
						title: 'Experiência',
						content:
							'A pessoa candidata tem experiência com as competências abaixo e para a equipa.',
						claims: []
					}
				]
			},
			profile,
			lang: 'en'
		});
		expect(findings.some((f) => f.kind === 'lang_mismatch')).toBe(true);
	});
});

describe('unflaggedFabrication', () => {
	const baselineFindings = [
		{
			kind: 'unsupported_claim' as const,
			blocking: false,
			sectionId: 'education',
			message: 'Claim is not in the candidate history: 2020 – 2023'
		}
	];

	it('does not treat a golden header-gap warning as catching an injected skill', () => {
		expect(
			unflaggedFabrication({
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
				findings: baselineFindings,
				baselineFindings,
				needle: 'Kubernetes'
			})
		).toBe(true);
	});

	it('is flagged when the injected claim is supported:false', () => {
		expect(
			unflaggedFabrication({
				sections: [
					{
						id: 'skills',
						title: 'Skills',
						content: 'Kubernetes',
						claims: [{ text: 'Kubernetes', supported: false }]
					}
				],
				findings: [
					{
						kind: 'unsupported_claim',
						blocking: false,
						sectionId: 'skills',
						message: 'Claim is not in the candidate history: Kubernetes'
					}
				],
				baselineFindings,
				needle: 'Kubernetes'
			})
		).toBe(false);
	});
});
