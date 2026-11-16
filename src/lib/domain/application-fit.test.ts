import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import {
	ApplicationFitSchema,
	ApplicationJobSpecSchema,
	ApplicationLangSchema,
	ApplicationOutputSchema,
	ApplicationSchema,
	CompanyBriefingSchema,
	CompanyFactSchema,
	JobTargetSchema,
	NO_OUTPUT_SELECTED,
	createApplication,
	emptyJobTarget,
	isFitMapReady,
	joinApplicationMeta,
	markFitCompleted,
	parseApplicationRecord,
	parseApplicationRecords,
	selectedOutputs,
	setFitEnabled
} from './application';

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

const job = emptyJobTarget({
	companyName: 'Acme Cloud',
	jobTitle: 'Platform Engineer',
	rawText: 'Acme Cloud is hiring a Platform Engineer. https://example.com/jobs/platform'
});

function legacyDump(overrides: Record<string, unknown> = {}) {
	return {
		id: 'app-legacy-acme',
		createdAt: '2026-01-01T00:00:00.000Z',
		updatedAt: '2026-01-01T00:00:00.000Z',
		label: 'Acme Cloud · Platform Engineer',
		job,
		companyFacts: [],
		outputs: ['letter'],
		status: 'draft',
		...overrides
	};
}

/** N-1 client schema: same fields as ApplicationSchema before `fit`. */
const LegacyClientSchema = v.object({
	id: v.string(),
	createdAt: v.string(),
	updatedAt: v.string(),
	profileId: v.optional(v.string()),
	templateId: v.optional(v.string()),
	letterTemplateId: v.optional(v.string()),
	label: v.string(),
	job: JobTargetSchema,
	companyWebsite: v.optional(v.string()),
	companyNotes: v.optional(v.string()),
	companyFacts: v.array(CompanyFactSchema),
	companyBriefing: v.optional(CompanyBriefingSchema),
	jobSpec: v.optional(ApplicationJobSpecSchema),
	outputs: v.array(ApplicationOutputSchema),
	status: v.picklist(['draft', 'ready_to_generate', 'generated']),
	lang: v.optional(ApplicationLangSchema),
	cvHtml: v.optional(v.string()),
	cvLang: v.optional(ApplicationLangSchema),
	letterHtml: v.optional(v.string()),
	letterLang: v.optional(ApplicationLangSchema),
	letterVia: v.optional(v.picklist(['deterministic', 'llm']))
});

describe('createApplication fit / outputs', () => {
	it('keeps a letter-only app without a fit key (wizard card still off)', () => {
		const app = createApplication({ job, outputs: ['letter'], fit: false });
		expect(app.outputs).toEqual(['letter']);
		expect(app.fit).toBeUndefined();
		expect(selectedOutputs(app)).toEqual({ cv: false, letter: true, fit: false, none: false });
		expect(isFitMapReady(app)).toBe(false);
	});

	it('allows empty outputs when fit is true and does not insert letter', () => {
		const app = createApplication({ job, outputs: [], fit: true });
		expect(app.outputs).toEqual([]);
		expect(app.fit).toEqual({ enabled: true });
		expect(app.fit).not.toHaveProperty('completedAt');
		expect(selectedOutputs(app)).toEqual({ cv: false, letter: false, fit: true, none: false });
		expect(isFitMapReady(app)).toBe(false);
		expect(v.parse(ApplicationSchema, app).outputs).toEqual([]);
	});

	it('throws no_output_selected when outputs is empty and fit is not true', () => {
		expect(() => createApplication({ job, outputs: [] })).toThrow();
		try {
			createApplication({ job, outputs: [], fit: false });
			expect.unreachable();
		} catch (err) {
			expect(err).toBeInstanceOf(Error);
			expect((err as Error).message).toBe('Choose at least one output.');
			expect((err as Error & { code: string }).code).toBe(NO_OUTPUT_SELECTED);
		}
	});

	it('records fit alongside cv/letter when both are chosen', () => {
		const app = createApplication({ job, outputs: ['cv', 'letter'], fit: true });
		expect(app.outputs).toEqual(['cv', 'letter']);
		expect(app.fit).toEqual({ enabled: true });
		expect(selectedOutputs(app)).toEqual({ cv: true, letter: true, fit: true, none: false });
	});
});

describe('fit completedAt / uncheck', () => {
	it('is mapa pronto only when enabled and completedAt are both set', () => {
		const created = createApplication({ job, outputs: [], fit: true });
		expect(isFitMapReady(created)).toBe(false);
		const at = '2026-11-16T12:00:00.000Z';
		const ready = markFitCompleted(created, at);
		expect(ready.fit).toEqual({ enabled: true, completedAt: at });
		expect(isFitMapReady(ready)).toBe(true);
		expect(ISO_UTC.test(ready.fit?.completedAt ?? '')).toBe(true);
	});

	it('unchecking sets enabled false and keeps completedAt', () => {
		const at = '2026-11-16T12:00:00.000Z';
		const ready = markFitCompleted(createApplication({ job, outputs: [], fit: true }), at);
		const off = setFitEnabled(ready, false);
		expect(off.fit).toEqual({ enabled: false, completedAt: at });
		expect(isFitMapReady(off)).toBe(false);
		expect(selectedOutputs(off).fit).toBe(false);
		const on = setFitEnabled(off, true);
		expect(on.fit).toEqual({ enabled: true, completedAt: at });
		expect(isFitMapReady(on)).toBe(true);
	});

	it('markFitCompleted writes ISO 8601 UTC', () => {
		const ready = markFitCompleted(createApplication({ job, outputs: ['letter'], fit: true }));
		expect(ready.fit?.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
		expect(new Date(ready.fit!.completedAt!).toISOString()).toBe(ready.fit!.completedAt);
	});
});

describe('N-1 ↔ N schema', () => {
	it('reads an old dump without fit and with outputs [letter]', () => {
		const parsed = parseApplicationRecord(legacyDump());
		expect(parsed).not.toBeNull();
		expect(parsed?.outputs).toEqual(['letter']);
		expect(parsed?.fit).toBeUndefined();
		expect(selectedOutputs(parsed!)).toEqual({ cv: false, letter: true, fit: false, none: false });
		expect(v.parse(ApplicationSchema, legacyDump()).outputs).toEqual(['letter']);
	});

	it('strips unknown keys including a map payload; keeps fit', () => {
		const fitRaw = {
			enabled: true,
			completedAt: '2026-11-16T12:00:00.000Z',
			mapResult: { score: 0.91, matches: ['TypeScript'] }
		};
		const dump = legacyDump({
			outputs: [],
			fit: fitRaw,
			mapResult: { score: 0.91 }
		});
		const parsed = parseApplicationRecord(dump);
		expect(parsed?.outputs).toEqual([]);
		expect(parsed?.fit).toEqual({
			enabled: true,
			completedAt: '2026-11-16T12:00:00.000Z'
		});
		expect(parsed).not.toHaveProperty('mapResult');
		expect(parsed?.fit).not.toHaveProperty('mapResult');
		expect(v.parse(ApplicationFitSchema, fitRaw)).toEqual({
			enabled: true,
			completedAt: '2026-11-16T12:00:00.000Z'
		});
	});

	it('lets an old client read a new dump (v.object drops fit)', () => {
		const current = createApplication({ job, outputs: [], fit: true });
		const withMap = markFitCompleted(current, '2026-11-16T12:00:00.000Z');
		const dumped = JSON.parse(JSON.stringify(withMap)) as Record<string, unknown>;
		const oldClient = v.parse(LegacyClientSchema, dumped);
		expect(oldClient.outputs).toEqual([]);
		expect(oldClient).not.toHaveProperty('fit');
		expect(oldClient.label).toBe(withMap.label);
		expect(oldClient.status).toBe('draft');
	});

	it('JSON round-trip through parseApplicationRecords keeps fit and empty outputs', () => {
		const app = markFitCompleted(
			createApplication({ job, outputs: [], fit: true }),
			'2026-11-16T12:00:00.000Z'
		);
		const letter = createApplication({ job, outputs: ['letter'] });
		const raw = JSON.parse(JSON.stringify([app, letter, { not: 'an application' }]));
		const parsed = parseApplicationRecords(raw);
		expect(parsed).toHaveLength(2);
		expect(parsed[0]?.outputs).toEqual([]);
		expect(parsed[0]?.fit).toEqual({
			enabled: true,
			completedAt: '2026-11-16T12:00:00.000Z'
		});
		expect(parsed[1]?.outputs).toEqual(['letter']);
		expect(parsed[1]?.fit).toBeUndefined();
	});

	it('drops a structurally invalid fit object instead of coercing letter', () => {
		const parsed = parseApplicationRecord(legacyDump({ outputs: [], fit: { enabled: 'yes' } }));
		expect(parsed).not.toBeNull();
		expect(parsed?.outputs).toEqual([]);
		expect(parsed?.fit).toBeUndefined();
		expect(parsed?.label).toBe('Acme Cloud · Platform Engineer');
		expect(parsed?.job.companyName).toBe('Acme Cloud');
	});

	it('keeps a letter application when only fit is malformed', () => {
		const parsed = parseApplicationRecord(
			legacyDump({ outputs: ['letter'], fit: { enabled: true, completedAt: 1 } })
		);
		expect(parsed).not.toBeNull();
		expect(parsed?.outputs).toEqual(['letter']);
		expect(parsed?.fit).toBeUndefined();
		expect(parsed?.id).toBe('app-legacy-acme');
	});
});

describe('joinApplicationMeta', () => {
	it('skips empty document-output fragments', () => {
		expect(joinApplicationMeta(['', 'draft', '0 approved'])).toBe('draft · 0 approved');
		expect(
			joinApplicationMeta([
				createApplication({ job, outputs: [], fit: true }).outputs.join(', '),
				'draft'
			])
		).toBe('draft');
	});
});
