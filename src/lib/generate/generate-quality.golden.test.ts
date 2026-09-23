/**
 * Golden regressions from generate-quality failures (anonymized).
 * Keep fixtures small — they guard letter/CV content truth, not chrome.
 */
import { describe, expect, it } from 'vitest';
import { buildLetterDeterministic } from '$lib/letter/build';
import { buildCvHtml } from '$lib/cv/build';
import { getTemplate } from '$lib/domain/template';
import { sanitizeProfileForGenerate } from '$lib/profile/sanitize-for-generate';
import { partitionCompanyFacts } from '$lib/text/claims';
import type { Profile } from '$lib/domain/profile';
import type { JobTarget } from '$lib/domain/application';

const job: JobTarget = {
	source: 'paste',
	rawText: 'Senior Engineer at Skeelo LatAm reading products',
	companyName: 'Skeelo',
	jobTitle: 'Senior Engineer',
	keywords: ['typescript', 'aws']
};

const messyProfile: Profile = {
	id: 'p-golden',
	updatedAt: new Date().toISOString(),
	identity: {
		fullName: 'Alex Example',
		email: 'alex@example.com',
		headline: 'Engenheiro de Software'
	},
	summary: 'Builds reliable platforms on AWS.',
	experience: [
		{
			id: 'e1',
			title: 'Software Engineer',
			company: 'PriorCo',
			bullets: [
				'Built a secure data export pipeline with AWS',
				'Lambda and Step Functions for billing.',
				'Company: Skeelo',
				'x'
			]
		}
	],
	education: [],
	skills: ['TypeScript', 'AWS'],
	languages: ['Portuguese', 'English'],
	links: [],
	rawSources: [],
	needsUserInput: []
};

describe('generate-quality golden fixtures', () => {
	it('letter never pastes Company: metadata into why-company', () => {
		const letter = buildLetterDeterministic({
			profile: messyProfile,
			job,
			approvedFacts: [
				{
					id: '1',
					claim: 'Company: Skeelo',
					sourceType: 'job_post',
					status: 'approved'
				},
				{
					id: '2',
					claim: 'Role: Senior Engineer',
					sourceType: 'job_post',
					status: 'approved'
				},
				{
					id: '3',
					claim: 'Skeelo builds digital reading products for Latin America.',
					sourceType: 'company_site',
					status: 'approved'
				}
			],
			lang: 'pt'
		});
		expect(letter.plainText).toMatch(/Skeelo builds digital reading/i);
		expect(letter.plainText).not.toMatch(/Company:\s*Skeelo/i);
		expect(letter.plainText).not.toMatch(/Role:\s*Senior/i);
		expect(letter.plainText).toMatch(/Candidato-me/i);
	});

	it('sanitizer rejoins soft-wrapped bullets and drops junk', () => {
		const cleaned = sanitizeProfileForGenerate(messyProfile);
		const bullets = cleaned.experience[0]?.bullets ?? [];
		expect(bullets.some((b) => /Lambda and Step Functions/i.test(b))).toBe(true);
		expect(bullets.some((b) => /^Lambda\b/i.test(b))).toBe(false);
		expect(bullets.some((b) => /Company:\s*Skeelo/i.test(b))).toBe(false);
		expect(bullets.some((b) => b === 'x')).toBe(false);
	});

	it('CV HTML uses sanitized bullets', () => {
		const html = buildCvHtml({
			profile: messyProfile,
			template: getTemplate('harvard-college'),
			lang: 'en',
			job
		});
		expect(html).toMatch(/Built a secure data export pipeline with AWS Lambda and Step Functions/i);
		expect(html).not.toMatch(/Company:\s*Skeelo/);
		expect(html).not.toMatch(/<li>x<\/li>/);
	});

	it('partitions metadata vs narrative for UI', () => {
		const { metadata, narrative } = partitionCompanyFacts([
			{
				id: '1',
				claim: 'Company: Skeelo',
				sourceType: 'job_post',
				status: 'proposed'
			},
			{
				id: '2',
				claim: 'Skeelo builds digital reading products for Latin America.',
				sourceType: 'company_site',
				status: 'proposed'
			}
		]);
		expect(metadata).toHaveLength(1);
		expect(narrative).toHaveLength(1);
	});
});
