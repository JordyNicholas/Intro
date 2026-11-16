import { describe, expect, it } from 'vitest';
import { emptyJobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { jobSourceHash } from './jobspec-view';
import { fitMapCopy, fitMapResultFor, fitStatusLabel } from './fit-map-view';
import { requirementStatusCopy, requirementStatusFromFit } from './requirement-row';

describe('fitMapResultFor', () => {
	it('returns jd_empty for a blank posting even when leftover spec tokens exist', () => {
		const job = emptyJobTarget({ rawText: '', companyName: 'Acme Cloud' });
		const result = fitMapResultFor(
			job,
			{
				mustHave: ['TypeScript'],
				keywords: ['Kubernetes'],
				excerpt: 'leftover',
				edited: true,
				sourceHash: jobSourceHash('')
			},
			emptyProfile({ id: 'p', skills: ['TypeScript'] }),
			'en'
		);
		expect(result).toEqual({ ok: false, code: 'jd_empty' });
	});

	it('returns profile_empty instead of a zeroed map', () => {
		const job = emptyJobTarget({
			rawText: 'Acme Cloud is hiring a TypeScript engineer.',
			companyName: 'Acme Cloud'
		});
		const result = fitMapResultFor(
			job,
			{
				mustHave: ['TypeScript'],
				keywords: [],
				excerpt: job.rawText,
				edited: true,
				sourceHash: jobSourceHash(job.rawText)
			},
			emptyProfile({
				id: 'identity-only',
				identity: { fullName: 'Jordan Example', headline: 'TypeScript' }
			}),
			'pt'
		);
		expect(result).toEqual({ ok: false, code: 'profile_empty' });
	});
});

describe('fitMapCopy', () => {
	it('labels status in both languages without relying on color', () => {
		const en = fitMapCopy('en');
		const pt = fitMapCopy('pt');
		expect(fitStatusLabel('evidenced', en)).toBe(requirementStatusCopy('en').covered);
		expect(fitStatusLabel('weak', en)).toBe(requirementStatusCopy('en').partial);
		expect(fitStatusLabel('not_found', en)).toBe(requirementStatusCopy('en').gap);
		expect(requirementStatusFromFit('evidenced')).toBe('covered');
		expect(requirementStatusFromFit('weak')).toBe('partial');
		expect(requirementStatusFromFit('not_found')).toBe('gap');
		expect(fitStatusLabel('evidenced', pt)).toBe('Coberto');
		expect(fitStatusLabel('weak', pt)).toBe('Parcial');
		expect(fitStatusLabel('not_found', pt)).toBe('Em falta');
	});
});
