import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as v from 'valibot';
import { createApplication, emptyJobTarget } from '$lib/domain/application';
import {
	emptyWizardDraft,
	FIT_CARD_SELECTABLE,
	normalizeWizardDraftFit,
	parseWizardDraft,
	parseWizardDraftJson,
	WizardDraftSchema,
	WIZARD_DRAFT_VERSION
} from './wizard-draft';

const LEGACY_DUMP = {
	step: 'company',
	jobUrl: 'https://example.com/jobs/platform',
	jobPaste: '',
	jobTitle: 'Platform Engineer',
	companyWebsite: 'https://example.com',
	companyNotes: 'Acme Cloud notes.',
	job: emptyJobTarget({
		source: 'url',
		url: 'https://example.com/jobs/platform',
		companyName: 'Acme Cloud',
		jobTitle: 'Platform Engineer',
		rawText: 'Acme Cloud is hiring a Platform Engineer.'
	}),
	facts: [
		{
			id: 'fact-1',
			claim: 'Acme Cloud is a B2B platform.',
			sourceType: 'company_site',
			sourceUrl: 'https://example.com',
			status: 'proposed'
		}
	],
	outputs: ['letter'],
	templateId: 'harvard-college',
	letterTemplateId: 'harvard-mcs',
	lang: 'en',
	updatedAt: '2026-01-01T00:00:00.000Z'
};

describe('wizard draft v2', () => {
	it('validates the empty draft as not chosen', () => {
		const draft = emptyWizardDraft('br-estrategico');
		expect(draft.templateId).toBe('br-estrategico');
		expect(draft.outputs).toEqual([]);
		expect(draft.fit).toBe(false);
		expect(draft.draftVersion).toBe(WIZARD_DRAFT_VERSION);
		expect(() => v.parse(WizardDraftSchema, draft)).not.toThrow();
	});

	it('migrates a legacy dump (including factory letter + templates) to not chosen', () => {
		const migrated = parseWizardDraft(LEGACY_DUMP);
		expect(migrated).not.toBeNull();
		expect(migrated?.draftVersion).toBe(2);
		expect(migrated?.outputs).toEqual([]);
		expect(migrated?.fit).toBe(false);
		expect(migrated?.step).toBe('details');
		expect(migrated?.jobUrl).toBe('https://example.com/jobs/platform');
		expect(migrated?.jobTitle).toBe('Platform Engineer');
		expect(migrated?.job?.companyName).toBe('Acme Cloud');
		expect(migrated?.companyWebsite).toBe('https://example.com');
		expect(migrated?.companyNotes).toBe('Acme Cloud notes.');
		expect(migrated?.facts).toHaveLength(1);
		expect(migrated?.templateId).toBe('harvard-college');
		expect(migrated?.letterTemplateId).toBe('harvard-mcs');
	});

	it('maps a stored company step through toStepId onto details', () => {
		const parsed = parseWizardDraft({
			draftVersion: 2,
			step: 'company',
			jobUrl: '',
			jobPaste: '',
			companyWebsite: '',
			companyNotes: '',
			job: null,
			facts: [],
			outputs: ['letter'],
			fit: false,
			updatedAt: '2026-11-16T00:00:00.000Z'
		});
		expect(parsed?.step).toBe('details');
		expect(parsed?.outputs).toEqual(['letter']);
	});

	it('preserves a v2 dump including empty outputs and fit', () => {
		const v2 = {
			draftVersion: 2,
			step: 'outputs',
			jobUrl: '',
			jobPaste: 'Acme Cloud is hiring a Platform Engineer for the platform team.',
			companyWebsite: '',
			companyNotes: '',
			job: null,
			facts: [],
			outputs: ['cv'],
			fit: true,
			templateId: 'harvard-college',
			letterTemplateId: 'harvard-mcs',
			lang: 'pt',
			updatedAt: '2026-11-16T00:00:00.000Z'
		};
		const parsed = parseWizardDraft(v2);
		expect(FIT_CARD_SELECTABLE).toBe(true);
		expect(parsed).toEqual(v2);
		expect(parsed?.outputs).toEqual(['cv']);
		expect(parsed?.fit).toBe(true);
		const none = parseWizardDraft({ ...v2, outputs: [], fit: false });
		expect(none?.outputs).toEqual([]);
		expect(none?.fit).toBe(false);
	});

	it('normalizes draft.fit to the real card selection', () => {
		expect(normalizeWizardDraftFit(true, false)).toBe(false);
		expect(normalizeWizardDraftFit(true, true)).toBe(true);
		expect(normalizeWizardDraftFit(false, true)).toBe(false);
	});

	it('restored fit:true with cv/letter records Application.fit when the card is on', () => {
		const job = emptyJobTarget({
			companyName: 'Acme Cloud',
			jobTitle: 'Platform Engineer',
			rawText: 'Acme Cloud is hiring a Platform Engineer.'
		});
		const dump = {
			draftVersion: 2,
			step: 'details',
			jobUrl: 'https://example.com/jobs/platform',
			jobPaste: '',
			jobTitle: 'Platform Engineer',
			companyWebsite: '',
			companyNotes: '',
			job,
			facts: [],
			outputs: ['cv', 'letter'],
			fit: true,
			templateId: 'harvard-college',
			letterTemplateId: 'harvard-mcs',
			lang: 'en',
			updatedAt: '2026-11-16T00:00:00.000Z'
		};
		const draft = parseWizardDraft(dump);
		expect(draft?.fit).toBe(true);
		expect(draft?.outputs).toEqual(['cv', 'letter']);
		expect(draft?.job).not.toBeNull();
		// Same inputs as new/+page.svelte create(): normalized fit, never dump.fit raw.
		const app = createApplication({
			job: draft!.job!,
			outputs: draft!.outputs,
			fit: normalizeWizardDraftFit(draft!.fit)
		});
		expect(app.outputs).toEqual(['cv', 'letter']);
		expect(app.fit).toEqual({ enabled: true });
	});

	it('new application page normalizes fit instead of passing the raw draft flag', () => {
		const src = readFileSync(
			resolve(import.meta.dirname, '../../routes/app/applications/new/+page.svelte'),
			'utf8'
		);
		expect(src).toContain('fit: outputs.length > 0 || normalizeWizardDraftFit(fit)');
		expect(src).toContain('fit = normalizeWizardDraftFit(draft.fit)');
		const wizard = readFileSync(
			resolve(import.meta.dirname, '../components/ApplicationWizard.svelte'),
			'utf8'
		);
		expect(wizard).toContain('FIT_CARD_SELECTABLE');
		expect(wizard).not.toContain('fitEnabled');
		expect(wizard).not.toContain('comingSoon');
	});

	it('does not pass a raw dump.fit through when the card is off', () => {
		expect(normalizeWizardDraftFit(true, false)).toBe(false);
		const job = emptyJobTarget({
			companyName: 'Acme Cloud',
			jobTitle: 'Platform Engineer',
			rawText: 'Acme Cloud is hiring a Platform Engineer.'
		});
		const app = createApplication({
			job,
			outputs: ['letter'],
			fit: normalizeWizardDraftFit(true, false)
		});
		expect(app.fit).toBeUndefined();
	});

	it('returns null for invalid JSON and non-objects', () => {
		expect(parseWizardDraftJson('{')).toBeNull();
		expect(parseWizardDraftJson('not json')).toBeNull();
		expect(parseWizardDraft(null)).toBeNull();
		expect(parseWizardDraft([])).toBeNull();
		expect(parseWizardDraft('x')).toBeNull();
	});

	it('returns null when a v2 dump fails the schema', () => {
		expect(
			parseWizardDraft({
				draftVersion: 2,
				step: 'job',
				outputs: ['nope']
			})
		).toBeNull();
	});
});
