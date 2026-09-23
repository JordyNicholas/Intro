import { describe, expect, it } from 'vitest';
import { createApplication, emptyJobTarget, resolveApplicationLang } from './application';

describe('resolveApplicationLang', () => {
	it('prefers lang over legacy dual fields', () => {
		expect(
			resolveApplicationLang({ lang: 'pt', cvLang: 'en', letterLang: 'en' })
		).toBe('pt');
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
});
