import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import {
	ApplicationJobSpecSchema,
	ApplicationSchema,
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
});
