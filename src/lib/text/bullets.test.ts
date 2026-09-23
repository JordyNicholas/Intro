import { describe, expect, it } from 'vitest';
import { pushOrJoinBullet, rejoinSoftWrappedLines, shouldJoinBulletContinuation } from './bullets';
import { isLabeledMetadataClaim, narrativeClaims, stripClaimLabel } from './claims';

describe('bullet soft-wrap rejoin', () => {
	it('joins lowercase continuations onto the prior bullet', () => {
		expect(shouldJoinBulletContinuation('Built a secure export pipeline with AWS', 'Lambda and S3.')).toBe(
			true
		);
		expect(rejoinSoftWrappedLines(['- Shipped billing on AWS', 'Lambda for nightly jobs.'])).toEqual([
			'- Shipped billing on AWS Lambda for nightly jobs.'
		]);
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
});
