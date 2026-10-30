import { describe, expect, it } from 'vitest';
import { tailorFallbackNotice } from './fallback-reason';

describe('tailorFallbackNotice', () => {
	it('reports LLM success with optional latency', () => {
		expect(tailorFallbackNotice('CV', 'Harvard', 'llm', undefined, 420)).toBe(
			'CV tailored with your AI connection using Harvard · 420ms.'
		);
		expect(tailorFallbackNotice('Letter', 'MCS', 'llm')).toContain('facts allowlisted');
	});

	it('explains grounding and incomplete fallbacks', () => {
		expect(tailorFallbackNotice('CV', 'Harvard', 'deterministic', 'ungrounded')).toContain(
			'grounding'
		);
		expect(tailorFallbackNotice('Letter', 'MCS', 'deterministic', 'incomplete')).toContain(
			'incomplete'
		);
		expect(tailorFallbackNotice('CV', 'Harvard', 'deterministic', 'no_provider', 12)).toBe(
			'CV built from profile using Harvard (deterministic — no AI connection · 12ms).'
		);
		expect(tailorFallbackNotice('CV', 'Harvard', 'llm', undefined, 420, 'pt')).toContain(
			'conexão de IA'
		);
		expect(
			tailorFallbackNotice('Letter', 'MCS', 'deterministic', 'incomplete', undefined, 'pt')
		).toContain('incompleta');
	});
});
