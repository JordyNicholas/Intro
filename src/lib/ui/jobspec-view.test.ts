import { describe, expect, it, vi } from 'vitest';
import { debounce } from '$lib/ux/debounce';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as v from 'valibot';
import {
	ApplicationJobSpecSchema,
	ApplicationSchema,
	createApplication,
	emptyJobTarget
} from '$lib/domain/application';
import { fnv1aHex } from '$lib/ai/prompts/hash';
import {
	JOBSPEC_FIXTURE_POSTING,
	JOBSPEC_FIXTURE_POSTING_CHANGED,
	JOBSPEC_FIXTURES
} from './jobspec-view.fixtures';
import {
	JOBSPEC_EXCERPT_CHARS,
	JOBSPEC_KEYWORD_CHARS,
	JOBSPEC_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_CHARS,
	JOBSPEC_MUST_HAVE_MAX,
	JOBSPEC_EXCERPT_SAVE_MS,
	JOBSPEC_UPDATED_NOTICE_MS,
	addChip,
	chipError,
	clipExcerptInput,
	saveJobSpecForId,
	startUpdatedNoticeTimer,
	deriveApplicationJobSpec,
	isJobSpecStale,
	jobSourceHash,
	jobSpecView,
	jobspecCopy,
	normalizeExcerpt,
	normalizeKeywords,
	normalizeMustHave,
	resolveApplicationJobSpec
} from './jobspec-view';

const adapter = readFileSync(resolve(import.meta.dirname, './jobspec-view.ts'), 'utf8');
const view = readFileSync(resolve(import.meta.dirname, '../components/JobSpecView.svelte'), 'utf8');
const desk = readFileSync(
	resolve(import.meta.dirname, '../../routes/app/applications/[id]/+page.svelte'),
	'utf8'
);

describe('jobspec-view adapter', () => {
	it('hashes JobTarget.rawText with FNV-1a', () => {
		expect(jobSourceHash(JOBSPEC_FIXTURE_POSTING)).toBe(fnv1aHex(JOBSPEC_FIXTURE_POSTING));
		expect(jobSourceHash(JOBSPEC_FIXTURE_POSTING)).not.toBe(
			jobSourceHash(JOBSPEC_FIXTURE_POSTING_CHANGED)
		);
	});

	it('normalizes keywords: trim, case-insensitive dedupe, max 30 × 60', () => {
		expect(normalizeKeywords(['  Java  ', 'java', 'JAVA', 'Spring'])).toEqual(['Java', 'Spring']);
		expect(normalizeKeywords(['x'.repeat(JOBSPEC_KEYWORD_CHARS + 8)])[0]?.length).toBe(
			JOBSPEC_KEYWORD_CHARS
		);
		const many = Array.from({ length: JOBSPEC_KEYWORD_MAX + 5 }, (_, i) => `kw-${i}`);
		expect(normalizeKeywords(many)).toHaveLength(JOBSPEC_KEYWORD_MAX);
		expect(normalizeKeywords(['', '   '])).toEqual([]);
	});

	it('normalizes mustHave: trim, case-insensitive dedupe, max 15 × 120', () => {
		expect(normalizeMustHave(['  Spring Boot  ', 'spring boot'])).toEqual(['Spring Boot']);
		expect(normalizeMustHave(['y'.repeat(JOBSPEC_MUST_HAVE_CHARS + 4)])[0]?.length).toBe(
			JOBSPEC_MUST_HAVE_CHARS
		);
		const many = Array.from({ length: JOBSPEC_MUST_HAVE_MAX + 3 }, (_, i) => `must-${i}`);
		expect(normalizeMustHave(many)).toHaveLength(JOBSPEC_MUST_HAVE_MAX);
	});

	it('clips excerpt at 2000 characters without moving the caret to the end', () => {
		expect(normalizeExcerpt('e'.repeat(JOBSPEC_EXCERPT_CHARS + 50))).toHaveLength(
			JOBSPEC_EXCERPT_CHARS
		);
		expect(clipExcerptInput('ok', 2)).toEqual({ value: 'ok', caret: 2 });
		expect(clipExcerptInput('e'.repeat(JOBSPEC_EXCERPT_CHARS + 8), 12)).toEqual({
			value: 'e'.repeat(JOBSPEC_EXCERPT_CHARS),
			caret: 12
		});
		expect(clipExcerptInput('e'.repeat(JOBSPEC_EXCERPT_CHARS + 8), 2004)).toEqual({
			value: 'e'.repeat(JOBSPEC_EXCERPT_CHARS),
			caret: JOBSPEC_EXCERPT_CHARS
		});
		expect(JOBSPEC_EXCERPT_SAVE_MS).toBe(400);
	});

	it('persists the excerpt after 400ms with fake timers', () => {
		vi.useFakeTimers();
		const fn = vi.fn();
		const save = debounce(fn, JOBSPEC_EXCERPT_SAVE_MS);
		save('typed');
		vi.advanceTimersByTime(399);
		expect(fn).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(fn).toHaveBeenCalledTimes(1);
		expect(fn).toHaveBeenCalledWith('typed');
		vi.useRealTimers();
	});

	it('writes a pending excerpt onto application A when the desk has switched to B', () => {
		const excerptA = 'Excerpt typed in application A.';
		const specA = { ...JOBSPEC_FIXTURES.edited.jobSpec, excerpt: excerptA, edited: true };
		const specB = JOBSPEC_FIXTURES.derived.jobSpec;
		const appA = createApplication({
			job: JOBSPEC_FIXTURES.edited.job,
			outputs: ['letter'],
			jobSpec: JOBSPEC_FIXTURES.edited.jobSpec
		});
		const appB = createApplication({
			job: JOBSPEC_FIXTURES.derived.job,
			outputs: ['cv'],
			jobSpec: specB
		});
		const apps = new Map<string, ReturnType<typeof createApplication>>([
			[appA.id, appA],
			[appB.id, appB]
		]);
		const load = (id: string) => apps.get(id) ?? null;
		const save = (app: ReturnType<typeof createApplication>) => {
			apps.set(app.id, app);
		};
		const current = saveJobSpecForId(appA.id, specA, appB, load, save);
		expect(current?.id).toBe(appB.id);
		expect(current?.jobSpec).toEqual(specB);
		expect(apps.get(appA.id)?.jobSpec?.excerpt).toBe(excerptA);
		expect(apps.get(appB.id)?.jobSpec).toEqual(specB);
	});

	it('derives an unedited spec from the posting, not candidate facts', () => {
		const spec = deriveApplicationJobSpec(JOBSPEC_FIXTURES.derived.job);
		expect(spec.edited).toBe(false);
		expect(spec.sourceHash).toBe(jobSourceHash(JOBSPEC_FIXTURE_POSTING));
		expect(spec.keywords.length).toBeGreaterThan(0);
		expect(spec.mustHave.some((item) => /java|spring/i.test(item))).toBe(true);
		expect(spec.excerpt).not.toMatch(/Jane Doe|I led|my experience/i);
	});

	it('re-derives in silence when edited is false and the posting hash drifted', () => {
		const view = jobSpecView(
			JOBSPEC_FIXTURES.staleUnedited.job,
			JOBSPEC_FIXTURES.staleUnedited.jobSpec
		);
		expect(view.silentRederive).toBe(true);
		expect(view.stale).toBe(false);
		expect(view.spec.edited).toBe(false);
		expect(view.spec.sourceHash).toBe(jobSourceHash(JOBSPEC_FIXTURE_POSTING_CHANGED));
	});

	it('keeps an edited spec and marks stale when the posting changed', () => {
		const view = jobSpecView(
			JOBSPEC_FIXTURES.staleEdited.job,
			JOBSPEC_FIXTURES.staleEdited.jobSpec
		);
		expect(view.silentRederive).toBe(false);
		expect(view.stale).toBe(true);
		expect(view.spec.keywords).toContain('hand-edited');
		expect(isJobSpecStale(view.spec, JOBSPEC_FIXTURES.staleEdited.job.rawText)).toBe(true);
	});

	it('derives silently when nothing is stored yet', () => {
		const view = jobSpecView(JOBSPEC_FIXTURES.derived.job, null);
		expect(view.silentRederive).toBe(true);
		expect(view.stale).toBe(false);
		expect(view.spec.sourceHash).toBe(jobSourceHash(JOBSPEC_FIXTURE_POSTING));
	});

	it('leaves a matching unedited spec alone', () => {
		const view = jobSpecView(JOBSPEC_FIXTURES.derived.job, JOBSPEC_FIXTURES.derived.jobSpec);
		expect(view.silentRederive).toBe(false);
		expect(view.stale).toBe(false);
		expect(view.spec).toEqual(JOBSPEC_FIXTURES.derived.jobSpec);
	});

	it('validates chip limits on the client', () => {
		expect(chipError('keyword', '', [], 'en')).toBe(jobspecCopy('en').emptyChip);
		expect(chipError('keyword', 'x'.repeat(JOBSPEC_KEYWORD_CHARS + 1), [], 'en')).toBe(
			jobspecCopy('en').tooLong(JOBSPEC_KEYWORD_CHARS)
		);
		expect(chipError('mustHave', 'y'.repeat(JOBSPEC_MUST_HAVE_CHARS + 1), [], 'pt')).toBe(
			jobspecCopy('pt').tooLong(JOBSPEC_MUST_HAVE_CHARS)
		);
		expect(chipError('keyword', 'extra', JOBSPEC_FIXTURES.atLimit.jobSpec.keywords, 'en')).toBe(
			jobspecCopy('en').atLimit(JOBSPEC_KEYWORD_MAX)
		);
		expect(chipError('keyword', 'Java', ['java'], 'en')).toBe(jobspecCopy('en').duplicate);
		expect(addChip('keyword', '  Kafka  ', ['java']).next).toEqual(['java', 'Kafka']);
	});

	it('states in EN and PT that keywords/mustHave are posting requirements', () => {
		const en = jobspecCopy('en');
		const pt = jobspecCopy('pt');
		expect(en.stale).toBe('The job posting changed since your edit');
		expect(pt.stale).toBe('A vaga mudou desde a sua edição');
		expect(en.lead).toMatch(/never facts about the candidate/i);
		expect(pt.lead).toMatch(/nunca fatos do candidato/i);
		expect(en.keywordsHint).toMatch(/not skills you claim/i);
		expect(pt.mustHaveHint).toMatch(/não são a sua experiência/i);
		expect(en.updated).toBe('Requirements updated');
		expect(pt.updated).toBe('Requisitos atualizados');
		expect(en.dismissUpdated).toBe('Dismiss requirements updated');
		expect(pt.dismissUpdated).toBe('Dispensar requisitos atualizados');
	});

	it('auto-hides the updated notice after the timeout', () => {
		vi.useFakeTimers();
		const hide = vi.fn();
		const timer = startUpdatedNoticeTimer(hide);
		vi.advanceTimersByTime(JOBSPEC_UPDATED_NOTICE_MS - 1);
		expect(hide).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(hide).toHaveBeenCalledTimes(1);
		timer.cancel();
		vi.useRealTimers();
	});

	it('cancels the updated-notice timer when dismissed early', () => {
		vi.useFakeTimers();
		const hide = vi.fn();
		const timer = startUpdatedNoticeTimer(hide);
		timer.cancel();
		vi.advanceTimersByTime(JOBSPEC_UPDATED_NOTICE_MS);
		expect(hide).not.toHaveBeenCalled();
		vi.useRealTimers();
	});

	it('pauses the updated-notice timer on pause and resumes the remainder', () => {
		vi.useFakeTimers();
		const hide = vi.fn();
		const timer = startUpdatedNoticeTimer(hide, 1000);
		vi.advanceTimersByTime(400);
		timer.pause();
		vi.advanceTimersByTime(5000);
		expect(hide).not.toHaveBeenCalled();
		timer.resume();
		vi.advanceTimersByTime(599);
		expect(hide).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(hide).toHaveBeenCalledTimes(1);
		timer.cancel();
		vi.useRealTimers();
	});

	it('keeps Application.jobSpec on schema parse so the existing save can persist it', () => {
		const jobSpec = JOBSPEC_FIXTURES.edited.jobSpec;
		expect(v.parse(ApplicationJobSpecSchema, jobSpec)).toEqual(jobSpec);
		const app = createApplication({
			job: emptyJobTarget({ rawText: JOBSPEC_FIXTURE_POSTING, jobTitle: 'Backend Engineer' }),
			outputs: ['letter'],
			jobSpec
		});
		expect(v.parse(ApplicationSchema, app).jobSpec).toEqual(jobSpec);
		const without = createApplication({
			job: emptyJobTarget({ rawText: 'x' }),
			outputs: ['cv']
		});
		expect(v.parse(ApplicationSchema, without).jobSpec).toBeUndefined();
	});

	it('uses the #108 resolver and saveApplication, with fixtures only in tests', () => {
		expect(jobSpecView).toBe(resolveApplicationJobSpec);
		expect(adapter).toContain("from '$lib/job/application-job-spec'");
		expect(adapter).not.toContain('JOBSPEC_FIXTURES');
		expect(adapter).not.toContain('JOBSPEC_FIXTURE_POSTING');
		expect(view).toContain('resolveApplicationJobSpec');
		expect(view).toContain('shouldPersistResolvedJobSpec');
		expect(view).not.toContain('JOBSPEC_FIXTURES');
		expect(desk).toContain('function saveJobSpecFor');
		expect(desk).toContain('saveJobSpecForId');
		expect(desk).toContain('getApplication');
		expect(desk).toContain('onSave={(spec, id) => saveJobSpecFor(id, spec)}');
		expect(view).toContain('boundApplicationId');
		expect(view).toContain('saveExcerpt.cancel');
		expect(view).toContain('saveExcerpt.flush');
		expect(desk).toContain('saveApplication');
		expect(desk).not.toContain("fetch('/api/job/spec");
		expect(view).not.toContain("fetch('/api/job/spec");
		expect(adapter).not.toContain("fetch('/api/job/spec");
		expect(view.match(/copy\.keywordsHint/g)).toHaveLength(1);
		expect(view.match(/copy\.mustHaveHint/g)).toHaveLength(1);
		expect(view).not.toContain('disabled={draft.keywords.length');
		expect(view).not.toContain('disabled={draft.mustHave.length');
		expect(view).toContain('aria-live="polite"');
		expect(view).toContain('data-jobspec="updated"');
		expect(view).toContain('dismissUpdated');
		expect(view).toContain('startUpdatedNoticeTimer');
		expect(view).toContain('updatedNoticeMs');
		expect(view).toContain('clipExcerptInput');
		expect(view).toContain('saveExcerpt.flush');
		expect(view).toContain('onblur={onExcerptBlur}');
	});
});
