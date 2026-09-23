import { describe, expect, it } from 'vitest';
import { tailorFallbackNotice } from './fallback-reason';

describe('tailorFallbackNotice', () => {
	it('reports LLM success with optional latency', () => {
		expect(tailorFallbackNotice('CV', 'Harvard', 'llm', undefined, 420)).toContain('420ms');
		expect(tailorFallbackNotice('Letter', 'MCS', 'llm')).toContain('facts allowlisted');
	});

	it('explains grounding and incomplete fallbacks', () => {
		expect(tailorFallbackNotice('CV', 'Harvard', 'deterministic', 'ungrounded')).toContain(
			'grounding'
		);
		expect(tailorFallbackNotice('Letter', 'MCS', 'deterministic', 'incomplete')).toContain(
			'incomplete'
		);
		expect(tailorFallbackNotice('CV', 'Harvard', 'deterministic', 'no_provider')).toContain(
			'no AI connection'
		);
	});
});
