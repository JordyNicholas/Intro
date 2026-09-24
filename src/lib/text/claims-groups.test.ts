import { describe, expect, it } from 'vitest';
import type { CompanyFact } from '$lib/domain/application';
import { claimClampsUntilWide, groupNarrativeBySource } from './claims';

function fact(id: string, sourceType: CompanyFact['sourceType'], claim: string): CompanyFact {
	return { id, claim, sourceType, status: 'proposed' };
}

describe('narrative groups', () => {
	it('puts notes first, then the company site, then LinkedIn', () => {
		const groups = groupNarrativeBySource([
			fact('li', 'linkedin', 'Posted a product launch.'),
			fact('about', 'about_page', 'The about page says they build reading apps.'),
			fact('note', 'user_notes', 'I want to mention the reading mission.'),
			fact('site', 'company_site', 'Skeelo builds digital reading products.'),
			fact('job', 'job_post', 'The posting describes a platform team.')
		]);
		expect(groups.map((group) => group.source)).toEqual([
			'user_notes',
			'company_site',
			'job_post',
			'linkedin'
		]);
		expect(groups[0]?.facts.map((item) => item.id)).toEqual(['note']);
		expect(groups[1]?.facts.map((item) => item.id)).toEqual(['about', 'site']);
		expect(groups[1]?.label).toBe('Company site');
		expect(groups[3]?.label).toBe('LinkedIn');
	});

	it('keeps a typed note open and clamps a long LinkedIn blurb until the pane is wide', () => {
		const note = fact('note', 'user_notes', 'x'.repeat(400));
		const activity = fact(
			'activity',
			'linkedin',
			'Activity: '.padEnd(180, 'The team shipped a reader update. ')
		);
		const shortPost = fact('short', 'linkedin', 'Hiring a platform engineer.');
		const site = fact('site', 'company_site', 'y'.repeat(400));

		expect(claimClampsUntilWide(note)).toBe(false);
		expect(claimClampsUntilWide(activity)).toBe(true);
		expect(claimClampsUntilWide(shortPost)).toBe(false);
		expect(claimClampsUntilWide(site)).toBe(false);
	});
});
