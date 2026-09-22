import { describe, expect, it } from 'vitest';
import { structureProfileFromText } from './structure';

const SAMPLE = `
Jordan Example
Platform Engineer
Cruzeiro, SP · jordan@example.com · +55 12 99999-0000
https://linkedin.com/in/jordan

Summary
Builds reliable data platforms on AWS.

Experience
Platform Engineer | Acme Cloud
Jan 2022 – Present
- Led PostgreSQL 15 to 17 upgrade
- Authored Step Functions release pipeline

Education
B.Sc. Computer Science
State University
2018 – 2021

Skills
TypeScript, AWS, PostgreSQL, Step Functions

Languages
English, Portuguese
`;

describe('structureProfileFromText', () => {
	it('extracts identity and sections from paste', () => {
		const profile = structureProfileFromText(SAMPLE, {
			source: { kind: 'paste', label: 'sample' }
		});

		expect(profile.identity.fullName).toBe('Jordan Example');
		expect(profile.identity.email).toMatch(/jordan@example.com/i);
		expect(profile.experience.length).toBeGreaterThan(0);
		expect(profile.experience[0]?.bullets.some((b) => /PostgreSQL/i.test(b))).toBe(true);
		expect(profile.skills.some((s) => /TypeScript/i.test(s))).toBe(true);
		expect(profile.rawSources[0]?.kind).toBe('paste');
	});

	it('flags missing experience when absent', () => {
		const profile = structureProfileFromText('Only a name\nAlex\nalex@test.com', {
			source: { kind: 'paste', label: 'thin' }
		});
		expect(profile.needsUserInput).toContain('experience');
	});
});
