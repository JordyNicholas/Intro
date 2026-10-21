import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import {
	ApplicationJobSpecSchema,
	ApplicationSchema,
	JOBSPEC_EXCERPT_CHARS,
	JOBSPEC_KEYWORD_CHARS,
	JOBSPEC_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_CHARS,
	JOBSPEC_MUST_HAVE_MAX,
	applicationJobSpecExceedsCaps,
	createApplication,
	emptyJobTarget,
	resolveApplicationLang
} from './application';

describe('resolveApplicationLang', () => {
	it('prefers lang over legacy dual fields', () => {
		expect(resolveApplicationLang({ lang: 'pt', cvLang: 'en', letterLang: 'en' })).toBe('pt');
	});

	it('falls back to cvLang then letterLang then en', () => {
		expect(resolveApplicationLang({ cvLang: 'pt' })).toBe('pt');
		expect(resolveApplicationLang({ letterLang: 'pt' })).toBe('pt');
		expect(resolveApplicationLang({})).toBe('en');
	});
});

describe('createApplication', () => {
	it('stores whole-process lang and mirrors legacy fields', () => {
		const app = createApplication({
			job: emptyJobTarget({ companyName: 'Acme', jobTitle: 'Engineer' }),
			outputs: ['cv', 'letter'],
			lang: 'pt'
		});
		expect(app.lang).toBe('pt');
		expect(app.cvLang).toBe('pt');
		expect(app.letterLang).toBe('pt');
		expect(resolveApplicationLang(app)).toBe('pt');
	});

	it('persists an optional Application.jobSpec without requiring it', () => {
		const jobSpec = {
			keywords: ['java'],
			mustHave: ['Spring Boot'],
			excerpt: 'Northwind Labs is hiring a backend engineer.',
			edited: true,
			sourceHash: 'abcd1234'
		};
		expect(v.parse(ApplicationJobSpecSchema, jobSpec)).toEqual(jobSpec);
		const withSpec = createApplication({
			job: emptyJobTarget({ rawText: 'Northwind Labs is hiring.', jobTitle: 'Backend Engineer' }),
			outputs: ['letter'],
			jobSpec
		});
		expect(v.parse(ApplicationSchema, withSpec).jobSpec).toEqual(jobSpec);
		const without = createApplication({
			job: emptyJobTarget({ rawText: 'x' }),
			outputs: ['cv']
		});
		expect(v.parse(ApplicationSchema, without).jobSpec).toBeUndefined();
	});

	it('rejects structurally invalid jobSpec (keywords: null)', () => {
		expect(
			v.safeParse(ApplicationJobSpecSchema, {
				keywords: null,
				mustHave: [],
				excerpt: '',
				edited: false,
				sourceHash: 'abcd1234'
			}).success
		).toBe(false);
	});

	it('normalizes over-limit keywords, mustHave, and excerpt on parse and create', () => {
		const oversized = {
			keywords: [
				'x'.repeat(JOBSPEC_KEYWORD_CHARS + 9),
				...Array.from({ length: JOBSPEC_KEYWORD_MAX + 4 }, (_, i) => `kw-${i}`)
			],
			mustHave: [
				'y'.repeat(JOBSPEC_MUST_HAVE_CHARS + 5),
				...Array.from({ length: JOBSPEC_MUST_HAVE_MAX + 3 }, (_, i) => `must-${i}`)
			],
			excerpt: 'e'.repeat(JOBSPEC_EXCERPT_CHARS + 50),
			edited: true,
			sourceHash: 'abcd1234'
		};
		const parsed = v.parse(ApplicationJobSpecSchema, oversized);
		expect(parsed.keywords).toHaveLength(JOBSPEC_KEYWORD_MAX);
		expect(parsed.keywords.every((item) => item.length <= JOBSPEC_KEYWORD_CHARS)).toBe(true);
		expect(parsed.mustHave).toHaveLength(JOBSPEC_MUST_HAVE_MAX);
		expect(parsed.mustHave.every((item) => item.length <= JOBSPEC_MUST_HAVE_CHARS)).toBe(true);
		expect(parsed.excerpt).toHaveLength(JOBSPEC_EXCERPT_CHARS);

		const app = createApplication({
			job: emptyJobTarget({ rawText: 'Northwind Labs is hiring.' }),
			outputs: ['letter'],
			jobSpec: oversized
		});
		expect(app.jobSpec?.keywords).toHaveLength(JOBSPEC_KEYWORD_MAX);
		expect(app.jobSpec?.excerpt).toHaveLength(JOBSPEC_EXCERPT_CHARS);
		expect(v.parse(ApplicationSchema, app).jobSpec?.mustHave).toHaveLength(JOBSPEC_MUST_HAVE_MAX);
		expect(applicationJobSpecExceedsCaps(oversized)).toBe(true);
		expect(
			applicationJobSpecExceedsCaps({
				keywords: ['java'],
				mustHave: ['Spring Boot'],
				excerpt: 'Northwind Labs is hiring.'
			})
		).toBe(false);
	});
});
