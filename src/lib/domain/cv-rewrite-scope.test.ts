import { expect, it } from 'vitest';
import { emptyProfile } from './profile';
import { borrowsOtherCvPassage, cvRewriteScope } from './cv-rewrite-scope';

const selected = 'Reviewed the internal billing API and release notes.';
const foreign = 'Built the payment gateway and deployed its monitoring pipeline.';
const profile = emptyProfile({
	experience: [
		{
			id: 'first',
			company: 'One',
			bullets: [selected, 'Authored the onboarding guide for operations.']
		},
		{ id: 'other', company: 'Two', bullets: [foreign] }
	],
	leadership: [{ id: 'lead', bullets: ['Organized a regional mentoring workshop.'] }],
	education: [{ id: 'degree', details: ['Presented research on distributed sensor networks.'] }]
});

it('identifies literal owner without guessing from a previously edited passage', () => {
	expect(cvRewriteScope(profile, selected).owner).toBe('experience:first');
	expect(cvRewriteScope(profile, 'Reviewed billing API notes.').owner).toBeUndefined();
	const duplicate = emptyProfile({
		experience: [...profile.experience, { id: 'third', bullets: [selected] }]
	});
	expect(cvRewriteScope(duplicate, selected).owner).toBeUndefined();
	expect(borrowsOtherCvPassage(duplicate, selected, foreign)).toBe(true);
});

it('rejects literal foreign proof, even if only a long fragment is copied', () => {
	for (const proposal of [
		foreign,
		'Built the payment gateway and deployed it.',
		'Authored the onboarding guide for operations.',
		'Organized a regional mentoring workshop.',
		'Presented research on distributed sensor networks.'
	]) {
		expect(borrowsOtherCvPassage(profile, selected, proposal)).toBe(true);
	}
	expect(
		borrowsOtherCvPassage(profile, selected, 'Reviewed the billing API and release notes.')
	).toBe(false);
	// Generic overlap is not a foreign claim.
	expect(borrowsOtherCvPassage(profile, selected, 'Reviewed billing API monitoring notes.')).toBe(
		false
	);
});

it('does not invent permission to add the unselected remainder of a matched source', () => {
	expect(borrowsOtherCvPassage(profile, 'Reviewed the internal billing API', selected)).toBe(true);
});
