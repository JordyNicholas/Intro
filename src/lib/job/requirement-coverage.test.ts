import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import { coverMustHave, coverRequirement } from './requirement-coverage';
import { candidateHistory } from '$lib/cv/tailor-schema';

const profile = emptyProfile({
	identity: { fullName: 'Jordan Example', headline: 'Platform Engineer' },
	experience: [
		{
			id: 'e1',
			title: 'Platform Engineer',
			company: 'Acme Cloud',
			bullets: ['Implemented partner integrations', 'lançamento go-to-market de produto']
		}
	],
	skills: ['TypeScript', 'PostgreSQL', 'P&D', 'C (embedded firmware)']
});

describe('coverMustHave', () => {
	it('marks a history skill covered with a profile quote', () => {
		const [row] = coverMustHave({ mustHave: ['TypeScript'] }, profile);
		expect(row).toMatchObject({ requirement: 'TypeScript', status: 'covered' });
		expect(row?.quote).toMatch(/TypeScript/i);
	});

	it('marks Kubernetes absent from history as a gap', () => {
		const [row] = coverMustHave({ mustHave: ['Kubernetes'] }, profile);
		expect(row).toMatchObject({ requirement: 'Kubernetes', status: 'gap' });
		expect(row?.quote).toBeUndefined();
	});

	it('marks C-level as a gap when the record only has C firmware', () => {
		const [row] = coverMustHave(
			{ mustHave: ['Experience presenting to C-level executives'] },
			profile
		);
		expect(row?.status).toBe('gap');
	});

	it('covers R&D from a P&D skill', () => {
		const [row] = coverMustHave({ mustHave: ['R&D'] }, profile);
		expect(row).toMatchObject({ requirement: 'R&D', status: 'covered' });
	});

	it('covers go-to-market from a Portuguese sibling bullet', () => {
		const [row] = coverMustHave({ mustHave: ['go-to-market'] }, profile);
		expect(row?.status).toBe('covered');
		expect(row?.quote).toMatch(/go-to-market/i);
	});

	it('returns an empty list when the spec has no mustHave', () => {
		expect(coverMustHave({ mustHave: [] }, profile)).toEqual([]);
		expect(coverMustHave(null, profile)).toEqual([]);
	});
});

describe('coverRequirement', () => {
	it('is partial when some but not all significant tokens match', () => {
		const history = candidateHistory(profile);
		const row = coverRequirement('TypeScript and Kubernetes', history);
		expect(row.status).toBe('partial');
		expect(row.quote).toBeTruthy();
	});
});
