import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { ApplicationFitReviewSchema, createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { deriveApplicationJobSpec, jobSourceHash } from '$lib/job/application-job-spec';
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

	it('reopens a completed review when re-parsing a legacy same-text spec adds requirements', () => {
		const job = {
			...posting,
			rawText: 'Requirements:\n- TypeScript\n- Kubernetes\n- Advanced English'
		};
		const legacy = {
			keywords: ['typescript', 'kubernetes'],
			mustHave: ['TypeScript', 'Kubernetes'],
			excerpt: job.rawText,
			edited: true,
			sourceHash: jobSourceHash(job.rawText)
		};
		const old = withReviewedFit(
			{ ...fixture(), job, jobSpec: legacy, cvHtml: '<p>Keep this edit</p>' },
			profile
		);
		expect(getFitReview(old, profile).complete).toBe(true);
		const migrated = { ...old, jobSpec: { ...legacy, edited: false } };
		const review = getFitReview(migrated, profile);
		expect(review.complete).toBe(false);
		expect(
			review.rows.find(({ item }) => item.term === 'Advanced English')?.decision
		).toBeUndefined();
		expect(review.rows.find(({ item }) => item.term === 'TypeScript')?.decision?.disposition).toBe(
			'supported'
		);
		expect(migrated.cvHtml).toBe('<p>Keep this edit</p>');
	});

	it('can save a decision for every visible requirement and keyword', () => {
		const jobSpec = {
			...deriveApplicationJobSpec(posting),
			edited: true,
			mustHave: Array.from({ length: 15 }, (_, i) => 'Requirement ' + i),
			keywords: Array.from({ length: 12 }, (_, i) => 'Topic ' + i)
		};
		const application = withReviewedFit({ ...fixture(), jobSpec }, profile);
		expect(application.fitReview?.decisions).toHaveLength(27);
		expect(v.safeParse(ApplicationFitReviewSchema, application.fitReview).success).toBe(true);
		expect(getFitReview(application, profile).complete).toBe(true);
	});

	it('recognizes Portuguese source evidence independent of the draft language', () => {
		const candidate = emptyProfile({
			experience: [
				{
					id: 'ops',
					company: 'Example',
					bullets: ['Montou um painel no Tableau para acompanhar atrasos.']
				}
			]
		});
		const app = createApplication({
			job: { ...posting, rawText: 'Requisitos: Tableau', jobTitle: 'Analista' },
			outputs: ['cv'],
			fit: true,
			lang: 'pt'
		});
		const reviewed = withReviewedFit(app, candidate);
		const translated = { ...reviewed, lang: 'en' as const };
		const review = getFitReview(translated, candidate);
		expect(review.complete).toBe(true);
		expect(review.rows.find(({ item }) => item.term === 'Tableau')).toMatchObject({
			item: { status: 'evidenced', evidence: [{ ref: { path: 'experience[0].bullets[0]' } }] },
			decision: { disposition: 'supported' }
		});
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
