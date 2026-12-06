import { describe, expect, it } from 'vitest';
import {
	pushOrJoinBullet,
	rejoinSoftWrappedLines,
	sanitizeBullets,
	shouldJoinBulletContinuation
} from './bullets';
import {
	formatMetadataFact,
	isLabeledMetadataClaim,
	narrativeClaims,
	partitionCompanyFacts,
	stripClaimLabel
} from './claims';

describe('bullet soft-wrap rejoin', () => {
	it('joins lowercase continuations onto the prior bullet', () => {
		expect(
			shouldJoinBulletContinuation('Built a secure export pipeline with AWS', 'Lambda and S3.')
		).toBe(true);
		expect(
			rejoinSoftWrappedLines(['- Shipped billing on AWS', 'Lambda for nightly jobs.'])
		).toEqual(['- Shipped billing on AWS Lambda for nightly jobs.']);
	});

	it('does not join a fresh bullet or a date line', () => {
		expect(shouldJoinBulletContinuation('First accomplishment.', '- Second bullet')).toBe(false);
		expect(shouldJoinBulletContinuation('Role at Acme', 'Jan 2022 – Present')).toBe(false);
	});

	it('pushOrJoinBullet merges wrap fragments', () => {
		const bullets: string[] = [];
		pushOrJoinBullet(bullets, 'Led PostgreSQL upgrade on');
		pushOrJoinBullet(bullets, 'Aurora with zero downtime.');
		pushOrJoinBullet(bullets, '- Separate win with metrics.');
		expect(bullets).toEqual([
			'Led PostgreSQL upgrade on Aurora with zero downtime.',
			'Separate win with metrics.'
		]);
	});

	it('pushOrJoinBullet keeps marked bullets separate even if prior is incomplete', () => {
		const bullets: string[] = [];
		pushOrJoinBullet(bullets, '- First item without end');
		pushOrJoinBullet(bullets, '- Second marked item');
		expect(bullets).toEqual(['First item without end', 'Second marked item']);
	});

	it('preserves each authored accomplishment even when the preceding item has no period', () => {
		const entries = [
			'Organizou a passagem de turno entre as equipes',
			'Revisou a pauta de ocorrências da semana',
			'com foco no atendimento e na expedição'
		];
		expect(sanitizeBullets(entries)).toEqual(entries);
	});

	it('sanitizeBullets drops junk and cleans whitespace within one entry', () => {
		expect(
			sanitizeBullets(['Built a secure export with AWS\nLambda for billing.', 'Company: Acme', 'x'])
		).toEqual(['Built a secure export with AWS Lambda for billing.']);
	});
});

describe('labeled claim filtering', () => {
	it('detects Company/Role/Location metadata', () => {
		expect(isLabeledMetadataClaim('Company: Skeelo')).toBe(true);
		expect(isLabeledMetadataClaim('Role: Senior Engineer')).toBe(true);
		expect(isLabeledMetadataClaim('Skeelo builds reader products for LatAm.')).toBe(false);
	});

	it('prefers narrative claims and can strip labels', () => {
		expect(
			narrativeClaims(['Company: Skeelo', 'We build digital reading products for Latin America.'])
		).toEqual(['We build digital reading products for Latin America.']);
		expect(stripClaimLabel('Company: Skeelo')).toBe('Skeelo');
	});

	it('partitions metadata vs narrative facts', () => {
		const { metadata, narrative } = partitionCompanyFacts([
			{
				id: '1',
				claim: 'Company: Skeelo',
				sourceType: 'job_post',
				status: 'proposed'
			},
			{
				id: '2',
				claim: 'Skeelo builds digital reading products.',
				sourceType: 'company_site',
				status: 'proposed'
			}
		]);
		expect(metadata.map((f) => f.id)).toEqual(['1']);
		expect(narrative.map((f) => f.id)).toEqual(['2']);
		expect(formatMetadataFact('Company: Skeelo')).toEqual({ label: 'Company', value: 'Skeelo' });
	});
});
