import { describe, expect, it } from 'vitest';
import { parseJobSpecLlm } from './job-spec-schema';

describe('parseJobSpecLlm', () => {
	it('accepts the extract_job_spec contract', () => {
		const parsed = parseJobSpecLlm({
			keywords: ['  Java  ', ''],
			mustHave: ['Spring Boot'],
			excerpt: '  Northwind Labs is hiring.  ',
			role: ' Backend Engineer ',
			company: 'Northwind Labs',
			language: 'en'
		});
		expect(parsed).toEqual({
			ok: true,
			value: {
				keywords: ['Java'],
				mustHave: ['Spring Boot'],
				excerpt: 'Northwind Labs is hiring.',
				role: 'Backend Engineer',
				company: 'Northwind Labs',
				language: 'en'
			}
		});
	});

	it('rejects missing required fields as schema_invalid input', () => {
		const parsed = parseJobSpecLlm({ keywords: ['java'] });
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) expect(parsed.message.length).toBeGreaterThan(0);
	});
});
