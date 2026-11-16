import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import { profileEvidenceSpans, profileHasEvidence } from './evidence';

const profile = emptyProfile({
	id: 'profile-jordan',
	identity: {
		fullName: 'Jordan Example',
		email: 'jordan.java@example.com',
		phone: '+1 (555) 010-2040',
		location: 'Remote',
		headline: 'Platform Engineer · JavaScript'
	},
	summary: 'Builds billing APIs at Acme Cloud.',
	experience: [
		{
			id: 'exp-1',
			company: 'Acme Cloud',
			title: 'Platform Engineer',
			bullets: ['Shipped TypeScript services.']
		}
	],
	leadership: [
		{
			id: 'lead-1',
			company: 'Campus Coding Club',
			title: 'President',
			bullets: ['Ran weekly workshops.']
		}
	],
	education: [
		{
			id: 'ed-1',
			school: 'Example University',
			degree: 'B.Sc. CS',
			details: ['Coursework: databases']
		}
	],
	skills: ['TypeScript', 'PostgreSQL'],
	languages: ['English'],
	certifications: ['Certified Kubernetes Administrator'],
	links: ['https://example.com/jordan']
});

describe('profileEvidenceSpans', () => {
	it('omits email, phone, fullName, location, links, and any job posting', () => {
		const texts = profileEvidenceSpans(profile).map((span) => span.text);
		expect(texts.join('\n')).not.toContain('jordan.java@example.com');
		expect(texts.join('\n')).not.toContain('555');
		expect(texts.join('\n')).not.toContain('Jordan Example');
		expect(texts.some((text) => text === 'Remote')).toBe(false);
		expect(texts.join('\n')).not.toContain('https://example.com/jordan');
	});

	it('includes headline, summary, experience, leadership, education, skills, languages, certifications', () => {
		const paths = profileEvidenceSpans(profile).map((span) => span.ref.path);
		expect(paths).toContain('identity.headline');
		expect(paths).toContain('summary');
		expect(paths).toContain('experience[0].title');
		expect(paths).toContain('experience[0].company');
		expect(paths).toContain('experience[0].bullets[0]');
		expect(paths).toContain('leadership[0].bullets[0]');
		expect(paths).toContain('education[0].degree');
		expect(paths).toContain('education[0].school');
		expect(paths).toContain('education[0].details[0]');
		expect(paths).toContain('skills[0]');
		expect(paths).toContain('languages[0]');
		expect(paths).toContain('certifications[0]');
	});

	it('uses canonical paths and literal headings', () => {
		const bullet = profileEvidenceSpans(profile).find(
			(span) => span.ref.path === 'experience[0].bullets[0]'
		);
		expect(bullet?.ref.heading).toBe('Platform Engineer');
		expect(bullet?.ref.subheading).toBe('Acme Cloud');
		expect(bullet?.text).toBe('Shipped TypeScript services.');
	});
});

describe('profileHasEvidence', () => {
	it('treats identity-only profiles as empty even when headline has tokens', () => {
		const identityOnly = emptyProfile({
			id: 'identity-only',
			identity: {
				fullName: 'Jordan Example',
				email: 'jordan@example.com',
				headline: 'JavaScript engineer'
			}
		});
		expect(profileHasEvidence(identityOnly)).toBe(false);
		expect(profileEvidenceSpans(identityOnly).length).toBeGreaterThan(0);
	});

	it('is true when certifications are the only non-identity field', () => {
		expect(
			profileHasEvidence(
				emptyProfile({
					id: 'certs-only',
					certifications: ['Certified Kubernetes Administrator']
				})
			)
		).toBe(true);
	});
});
