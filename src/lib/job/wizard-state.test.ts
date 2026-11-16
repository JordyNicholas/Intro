import { describe, expect, it } from 'vitest';
import { emptyJobTarget } from '$lib/domain/application';
import { emptyProfile, type Profile } from '$lib/domain/profile';
import { emptyWizardDraft, type WizardDraft } from './wizard-draft';
import {
	gates,
	selectedOutputs,
	stepPosition,
	toStepId,
	visibleSteps,
	type Gate,
	type SelectedOutputId
} from './wizard-state';

type Combo = {
	name: string;
	outputs: ('cv' | 'letter')[];
	fit: boolean;
};

/** 7 non-empty {cv, letter, fit} combos plus “nothing chosen”. */
const COMBOS: Combo[] = [
	{ name: 'none', outputs: [], fit: false },
	{ name: 'cv', outputs: ['cv'], fit: false },
	{ name: 'letter', outputs: ['letter'], fit: false },
	{ name: 'fit', outputs: [], fit: true },
	{ name: 'cv+letter', outputs: ['cv', 'letter'], fit: false },
	{ name: 'cv+fit', outputs: ['cv'], fit: true },
	{ name: 'letter+fit', outputs: ['letter'], fit: true },
	{ name: 'cv+letter+fit', outputs: ['cv', 'letter'], fit: true }
];

const JD_TEXT = 'Acme Cloud is hiring a Platform Engineer. See https://example.com/jobs/platform';

function draft(partial: Partial<WizardDraft> = {}): WizardDraft {
	return { ...emptyWizardDraft(), updatedAt: '2026-11-16T00:00:00.000Z', ...partial };
}

function profileWithEvidence(): Profile {
	return emptyProfile({
		id: 'profile-acme',
		experience: [
			{
				id: 'exp-1',
				company: 'Acme Cloud',
				title: 'Platform Engineer',
				bullets: ['Shipped billing APIs used by 40 enterprise customers.']
			}
		],
		skills: ['TypeScript']
	});
}

function codes(list: Gate[]): string[] {
	return list.map((gate) => `${gate.code}:${gate.output}:${gate.blocking}:${gate.fieldRef ?? ''}`);
}

describe('selectedOutputs', () => {
	it.each(COMBOS)('$name', (combo) => {
		const selected = selectedOutputs(draft({ outputs: combo.outputs, fit: combo.fit }));
		expect(selected.cv).toBe(combo.outputs.includes('cv'));
		expect(selected.letter).toBe(combo.outputs.includes('letter'));
		expect(selected.fit).toBe(combo.fit);
		expect(selected.none).toBe(combo.outputs.length === 0 && !combo.fit);
		const ids: SelectedOutputId[] = [];
		if (selected.cv) ids.push('cv');
		if (selected.letter) ids.push('letter');
		if (selected.fit) ids.push('fit');
		expect(selected.ids).toEqual(ids);
	});
});

describe('visibleSteps', () => {
	it.each(COMBOS)('$name', (combo) => {
		const steps = visibleSteps(draft({ outputs: combo.outputs, fit: combo.fit }));
		const showDetails = combo.outputs.includes('cv') || combo.outputs.includes('letter');
		const none = combo.outputs.length === 0 && !combo.fit;
		expect(steps.ids).toEqual(showDetails ? ['job', 'outputs', 'details'] : ['job', 'outputs']);
		expect(steps.total).toBe(none ? null : steps.ids.length);
		expect(steps.hidden).toEqual([]);
	});

	it('lists details as hidden when company/model data is stored but the step is not shown', () => {
		const stored = draft({
			outputs: [],
			fit: false,
			companyWebsite: 'https://example.com',
			companyNotes: 'Series B cloud.',
			templateId: 'harvard-college',
			letterTemplateId: 'harvard-mcs'
		});
		const steps = visibleSteps(stored);
		expect(steps.ids).toEqual(['job', 'outputs']);
		expect(steps.total).toBeNull();
		expect(steps.hidden).toEqual(['details']);
		expect(stored.companyWebsite).toBe('https://example.com');
		expect(stored.templateId).toBe('harvard-college');
		expect(stored.letterTemplateId).toBe('harvard-mcs');
	});

	it('does not wipe hidden details when cv/letter are unchecked', () => {
		const withDetails = draft({
			outputs: ['cv', 'letter'],
			fit: false,
			companyWebsite: 'https://example.com',
			companyNotes: 'Acme Cloud notes.',
			templateId: 'harvard-college',
			letterTemplateId: 'harvard-mcs',
			facts: [
				{
					id: 'fact-1',
					claim: 'Acme Cloud is a B2B platform.',
					sourceType: 'company_site',
					sourceUrl: 'https://example.com',
					status: 'proposed'
				}
			]
		});
		expect(visibleSteps(withDetails).ids).toContain('details');
		const unchecked: WizardDraft = { ...withDetails, outputs: [], fit: false };
		const steps = visibleSteps(unchecked);
		expect(steps.ids).toEqual(['job', 'outputs']);
		expect(steps.hidden).toEqual(['details']);
		expect(unchecked.companyWebsite).toBe(withDetails.companyWebsite);
		expect(unchecked.companyNotes).toBe(withDetails.companyNotes);
		expect(unchecked.templateId).toBe(withDetails.templateId);
		expect(unchecked.letterTemplateId).toBe(withDetails.letterTemplateId);
		expect(unchecked.facts).toEqual(withDetails.facts);
	});

	it('maps a legacy company dump to hidden details after outputs are cleared', () => {
		const legacy = draft({
			step: 'company',
			outputs: ['letter'],
			companyWebsite: 'https://example.com'
		});
		const none: WizardDraft = { ...legacy, outputs: [], fit: false };
		expect(toStepId(none.step)).toBe('details');
		expect(visibleSteps(none).hidden).toEqual(['details']);
	});
});

describe('stepPosition', () => {
	it.each(COMBOS)('$name indexes visible ids from 1', (combo) => {
		const steps = visibleSteps(draft({ outputs: combo.outputs, fit: combo.fit }));
		for (const [i, id] of steps.ids.entries()) {
			const pos = stepPosition(steps, id);
			expect(pos.id).toBe(id);
			expect(pos.index).toBe(i + 1);
			expect(pos.total).toBe(steps.total);
			expect(pos.totalKnown).toBe(steps.total != null);
		}
	});

	it('falls back to the last visible step when currentId is hidden or unknown', () => {
		const none = visibleSteps(draft({ outputs: [], fit: false }));
		expect(stepPosition(none, 'details')).toEqual({
			id: 'outputs',
			index: 2,
			total: null,
			totalKnown: false
		});
		const fitOnly = visibleSteps(draft({ outputs: [], fit: true }));
		expect(stepPosition(fitOnly, 'details')).toEqual({
			id: 'outputs',
			index: 2,
			total: 2,
			totalKnown: true
		});
		const withDetails = visibleSteps(draft({ outputs: ['cv'], fit: false }));
		expect(stepPosition(withDetails, 'job')).toMatchObject({ id: 'job', index: 1, total: 3 });
	});
});

describe('toStepId', () => {
	it('maps company to details and unknown to job', () => {
		expect(toStepId('job')).toBe('job');
		expect(toStepId('outputs')).toBe('outputs');
		expect(toStepId('details')).toBe('details');
		expect(toStepId('company')).toBe('details');
		expect(toStepId('nope')).toBe('job');
		expect(toStepId(undefined)).toBe('job');
	});
});

describe('gates', () => {
	const jdStates = [
		{ name: 'jd-present', jobPaste: JD_TEXT, job: emptyJobTarget({ rawText: JD_TEXT }) },
		{ name: 'jd-empty', jobPaste: '', job: null }
	] as const;
	const profileStates = [
		{ name: 'profile-empty', profile: emptyProfile({ id: 'profile-empty' }) },
		{ name: 'profile-present', profile: profileWithEvidence() }
	] as const;
	const titleStates = [
		{ name: 'title-absent', jobTitle: undefined },
		{ name: 'title-present', jobTitle: 'Platform Engineer' }
	] as const;
	const companyStates = [
		{ name: 'company-absent', companyWebsite: '', companyNotes: '' },
		{
			name: 'company-present',
			companyWebsite: 'https://example.com',
			companyNotes: 'Acme Cloud is a B2B platform.'
		}
	] as const;

	it('covers the 7 output combos × jd × profile × title × company', () => {
		for (const combo of COMBOS) {
			for (const jd of jdStates) {
				for (const profile of profileStates) {
					for (const title of titleStates) {
						const withoutCompany = gates(
							draft({
								outputs: combo.outputs,
								fit: combo.fit,
								jobPaste: jd.jobPaste,
								job: jd.job
									? emptyJobTarget({
											rawText: jd.job.rawText,
											jobTitle: title.jobTitle,
											companyName: 'Acme Cloud'
										})
									: title.jobTitle
										? emptyJobTarget({ jobTitle: title.jobTitle, rawText: '' })
										: null,
								jobTitle: title.jobTitle,
								companyWebsite: companyStates[0].companyWebsite,
								companyNotes: companyStates[0].companyNotes
							}),
							profile.profile
						);
						const withCompany = gates(
							draft({
								outputs: combo.outputs,
								fit: combo.fit,
								jobPaste: jd.jobPaste,
								job: jd.job
									? emptyJobTarget({
											rawText: jd.job.rawText,
											jobTitle: title.jobTitle,
											companyName: 'Acme Cloud'
										})
									: title.jobTitle
										? emptyJobTarget({ jobTitle: title.jobTitle, rawText: '' })
										: null,
								jobTitle: title.jobTitle,
								companyWebsite: companyStates[1].companyWebsite,
								companyNotes: companyStates[1].companyNotes
							}),
							profile.profile
						);

						expect(
							codes(withCompany),
							`${combo.name}/${jd.name}/${profile.name}/${title.name}`
						).toEqual(codes(withoutCompany));
						expect(withCompany.some((gate) => gate.fieldRef === 'facts')).toBe(false);
						expect(withCompany.some((gate) => gate.code === 'review_pending')).toBe(false);

						const none = combo.outputs.length === 0 && !combo.fit;
						if (none) {
							expect(withCompany).toEqual([
								{ code: 'no_output_selected', output: 'all', blocking: true }
							]);
							continue;
						}

						expect(withCompany.some((gate) => gate.code === 'no_output_selected')).toBe(false);

						const jdFit = withCompany.find(
							(gate) => gate.code === 'jd_empty' && gate.output === 'fit'
						);
						const jdCv = withCompany.find(
							(gate) => gate.code === 'jd_empty' && gate.output === 'cv'
						);
						const jdLetter = withCompany.find(
							(gate) => gate.code === 'jd_empty' && gate.output === 'letter'
						);
						if (jd.name === 'jd-empty') {
							if (combo.fit) {
								expect(jdFit).toEqual({
									code: 'jd_empty',
									output: 'fit',
									blocking: true,
									fieldRef: 'jobText'
								});
							} else expect(jdFit).toBeUndefined();
							if (combo.outputs.includes('cv')) {
								expect(jdCv).toEqual({
									code: 'jd_empty',
									output: 'cv',
									blocking: false,
									fieldRef: 'jobText'
								});
							} else expect(jdCv).toBeUndefined();
							if (combo.outputs.includes('letter')) {
								expect(jdLetter).toEqual({
									code: 'jd_empty',
									output: 'letter',
									blocking: false,
									fieldRef: 'jobText'
								});
							} else expect(jdLetter).toBeUndefined();
						} else {
							expect(jdFit).toBeUndefined();
							expect(jdCv).toBeUndefined();
							expect(jdLetter).toBeUndefined();
						}

						const titleGate = withCompany.find((gate) => gate.code === 'missing_job_title');
						if (combo.outputs.includes('letter') && title.name === 'title-absent') {
							expect(titleGate).toEqual({
								code: 'missing_job_title',
								output: 'letter',
								blocking: true,
								fieldRef: 'jobTitle'
							});
						} else {
							expect(titleGate).toBeUndefined();
						}

						const profileGate = withCompany.find((gate) => gate.code === 'profile_empty');
						if (profile.name === 'profile-empty') {
							expect(profileGate).toEqual({
								code: 'profile_empty',
								output: 'all',
								blocking: true,
								fieldRef: 'profile'
							});
						} else {
							expect(profileGate).toBeUndefined();
						}
					}
				}
			}
		}
	});

	it('treats identity-only profiles as empty evidence', () => {
		const identityOnly = emptyProfile({
			id: 'identity-only',
			identity: { fullName: 'Alex Rivera', email: 'alex@example.com' }
		});
		const list = gates(
			draft({ outputs: ['cv'], jobPaste: JD_TEXT, jobTitle: 'Engineer' }),
			identityOnly
		);
		expect(list.some((gate) => gate.code === 'profile_empty')).toBe(true);
	});
});
