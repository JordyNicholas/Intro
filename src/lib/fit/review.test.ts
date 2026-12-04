import { describe, expect, it } from 'vitest';
import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { withReviewedFit } from '$lib/testing/fit-review';
import { completeFitReview, decideFitRow, getFitReview } from './review';

const posting = {
	source: 'paste' as const,
	rawText: 'Backend Engineer\nRequirements:\n- TypeScript\n- Kubernetes',
	jobTitle: 'Backend Engineer',
	keywords: []
};

const profile = emptyProfile({
	experience: [
		{
			id: 'role',
			title: 'Engineer',
			company: 'Acme',
			start: '2023',
			end: '2025',
			bullets: ['Built a TypeScript service']
		}
	]
});

function fixture() {
	return createApplication({ job: posting, outputs: ['cv'], fit: true });
}

describe('fit review gate', () => {
	it('requires an explicit finish and accepts an acknowledged gap without inventing support', () => {
		const application = fixture();
		const report = getFitReview(application, profile);
		expect(report.rows.length).toBeGreaterThan(1);
		expect(report.complete).toBe(false);
		expect(completeFitReview(report)).toBeUndefined();

		const gap = report.rows.find(({ item }) => item.status === 'not_found')!;
		expect(decideFitRow(report, gap.fingerprint, 'supported')).toBeUndefined();
		expect(decideFitRow(report, gap.fingerprint, 'gap')?.decisions).toEqual([
			{ fingerprint: gap.fingerprint, disposition: 'gap', note: undefined }
		]);
		const supported = report.rows.find(({ item }) => item.status === 'evidenced')!;
		expect(decideFitRow(report, supported.fingerprint, 'partial', '  ')).toBeUndefined();
		expect(
			decideFitRow(report, supported.fingerprint, 'partial', 'Dates not stated')?.decisions[0]?.note
		).toBe('Dates not stated');

		const reviewed = withReviewedFit(application, profile);
		expect(getFitReview(reviewed, profile).complete).toBe(true);
		expect(
			getFitReview(
				{ ...reviewed, fitReview: { decisions: reviewed.fitReview!.decisions } },
				profile
			).complete
		).toBe(false);
	});

	it('rejects title-only/empty maps, stale JobSpecs and legacy ready markers', () => {
		const application = fixture();
		const jobSpec = { ...deriveApplicationJobSpec(posting), edited: true };
		expect(
			getFitReview({ ...application, job: { ...posting, rawText: posting.jobTitle } }, profile)
				.result
		).toEqual({ ok: false, code: 'jd_empty' });
		expect(
			getFitReview(
				{ ...application, job: { ...posting, rawText: 'New posting text' }, jobSpec },
				profile
			).staleSpec
		).toBe(true);
		const legacy = { ...application, fit: { enabled: true, completedAt: 'legacy' } };
		expect(getFitReview(legacy, profile).complete).toBe(false);
		expect(getFitReview(application, emptyProfile()).result).toEqual({
			ok: false,
			code: 'profile_empty'
		});
	});

	it('reopens affected decisions and locks the draft without mutating stored prose', () => {
		const application = withReviewedFit({ ...fixture(), cvHtml: '<p>Keep this edit</p>' }, profile);
		const edited = { ...profile, experience: [{ ...profile.experience[0]!, start: '2024' }] };
		const review = getFitReview(application, edited);
		expect(review.complete).toBe(false);
		expect(review.rows.find(({ item }) => item.term === 'TypeScript')?.decision).toBeUndefined();
		expect(review.rows.find(({ item }) => item.term === 'Kubernetes')?.decision?.disposition).toBe(
			'gap'
		);
		expect(application.cvHtml).toBe('<p>Keep this edit</p>');
		const changedPosting = {
			...application,
			job: { ...posting, rawText: posting.rawText.replace('Kubernetes', 'Docker') }
		};
		expect(getFitReview(changedPosting, profile).complete).toBe(false);
	});

	it('ignores presentation and contact changes that are not candidate evidence', () => {
		const application = withReviewedFit(fixture(), profile);
		const translated = { ...application, lang: 'pt' as const };
		expect(
			getFitReview(translated, {
				...profile,
				identity: { ...profile.identity, email: 'sample@example.com' }
			}).complete
		).toBe(true);
	});
});
