import { describe, expect, it } from 'vitest';
import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { getTemplate } from '$lib/domain/template';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { completeFitReview, getFitReview } from '$lib/fit/review';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { layoutCvHtml } from '$lib/export/pdf';
import { cvExperienceOptions } from './experience-plan';
import { tailorCv } from './tailor';

const mainBullet =
	'Automated TypeScript smoke checks in staging and cut review time from 18 to 7 minutes.';
const importantExtra =
	'Improved team TypeScript dashboards and cut time spent on manual reporting by 25%.';
const rejected = 'Owned production deployments without another contributor.';
const filler = (j: number) =>
	`Maintained existing dashboards, reviewed operational requests, and collaborated with other teams on reporting needs for service area ${j}.`;

async function fixture(details: string[] = []) {
	const profile = emptyProfile({
		identity: { fullName: 'Alex Example' },
		experience: Array.from({ length: 7 }, (_, i) => ({
			id: `role-${i}`,
			company: `Studio ${i}`,
			title: 'Developer',
			start: '2020',
			bullets: [
				...(i === 0 ? [mainBullet, importantExtra] : []),
				...Array.from({ length: 9 }, (_, j) => filler(j))
			]
		})),
		education: [{ id: 'education', school: 'Example College', degree: 'Engineering', details }],
		skills: [...Array.from({ length: 48 }, (_, i) => `Toolset ${i}`), 'TypeScript']
	});
	const job = {
		source: 'paste' as const,
		rawText: 'Required: TypeScript.',
		keywords: ['TypeScript']
	};
	const jobSpec = { ...deriveApplicationJobSpec(job), mustHave: ['TypeScript'], edited: true };
	const application = createApplication({ job, jobSpec, outputs: ['cv'], fit: true });
	const review = getFitReview(application, profile);
	application.fitReview = {
		decisions: review.rows.map(({ fingerprint, item }) => ({
			fingerprint,
			disposition:
				item.status === 'evidenced' ? 'supported' : item.status === 'weak' ? 'partial' : 'gap'
		}))
	};
	application.fitReview = completeFitReview(getFitReview(application, profile)) ?? undefined;
	const approval = await buildDraftApproval(application, profile);
	if (!approval.ok) throw new Error(approval.code);
	return {
		profile,
		job,
		jobSpec,
		template: getTemplate('harvard-college'),
		lang: 'en' as const,
		experienceApproval: { application, snapshot: approval.snapshot }
	};
}

describe('Assisted CV length', () => {
	it('ranks only fitted role bullets and never restores the full unfitted history', async () => {
		const input = await fixture();
		const manual = await tailorCv(input, null);
		expect((await layoutCvHtml(manual.html)).pages.length).toBe(2);
		expect(cvExperienceOptions(input.experienceApproval.snapshot)).not.toHaveLength(0);
		const fallbackBullets = manual.sections
			.find(({ id }) => id === 'experience')!
			.content.split('\n')
			.filter((line) => line.startsWith('- '))
			.sort();
		const result = await tailorCv(input, {
			id: 'length-replay',
			async completeJson<T>() {
				return {
					headerLines: ['Alex Example'],
					experienceOrder: [1],
					sections: [{ id: 'experience', title: 'Experience', content: `- ${rejected}` }]
				} as T;
			}
		});
		const assistedBullets = result.sections
			.find(({ id }) => id === 'experience')!
			.content.split('\n')
			.filter((line) => line.startsWith('- '))
			.sort();
		expect(result.via).toBe('llm');
		expect((await layoutCvHtml(result.html)).pages.length).toBeLessThanOrEqual(2);
		expect(assistedBullets).toEqual(fallbackBullets);
		expect(result.html).toContain(mainBullet);
		expect(result.html).not.toContain(rejected);
		expect(input.profile.experience[0]!.bullets).toHaveLength(11);
	});

	it('keeps a fitting deterministic draft and tells the user if supported prose overflows', async () => {
		const source = 'Applied software engineering methods in the laboratory '.repeat(350).trim();
		const input = await fixture([source]);
		const manual = await tailorCv(input, null);
		const result = await tailorCv(input, {
			id: 'overflow-replay',
			async completeJson<T>() {
				return {
					headerLines: ['Alex Example'],
					experienceOrder: [1],
					sections: [
						{
							id: 'education',
							title: 'Education',
							content: source
						}
					]
				} as T;
			}
		});
		expect(result).toMatchObject({
			html: manual.html,
			via: 'deterministic',
			fallbackReason: 'page_limit',
			trace: { fallbackReason: 'page_limit' }
		});
		expect((await layoutCvHtml(result.html)).pages.length).toBeLessThanOrEqual(2);
	});
});
