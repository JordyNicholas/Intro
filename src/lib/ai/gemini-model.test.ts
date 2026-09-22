import { describe, expect, it } from 'vitest';
import {
	GEMINI_SUGGESTED_MODELS,
	geminiModelNotFoundMessage,
	normalizeGeminiModelId
} from './gemini-model';
import { DEFAULT_MODELS } from '$lib/domain/ai-connection';

describe('normalizeGeminiModelId', () => {
	it('strips models/ prefix from ListModels resource names', () => {
		expect(normalizeGeminiModelId('models/gemini-3.5-flash-lite')).toBe('gemini-3.5-flash-lite');
	});

	it('trims whitespace and leaves bare ids alone', () => {
		expect(normalizeGeminiModelId('  gemini-3.5-flash  ')).toBe('gemini-3.5-flash');
	});
});

describe('gemini defaults', () => {
	it('defaults to a current free-tier Flash-Lite id', () => {
		expect(DEFAULT_MODELS.gemini).toBe('gemini-3.5-flash-lite');
		expect(GEMINI_SUGGESTED_MODELS.some((m) => m.id === DEFAULT_MODELS.gemini)).toBe(true);
	});

	it('explains retired 2.0 Flash ids', () => {
		const message = geminiModelNotFoundMessage('gemini-2.0-flash');
		expect(message).toContain('shut down');
		expect(message).toContain('gemini-3.5-flash-lite');
	});
});
