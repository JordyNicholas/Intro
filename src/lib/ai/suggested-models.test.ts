import { describe, expect, it } from 'vitest';
import {
	CURSOR_CLI_SUGGESTED_MODELS,
	suggestedModelsFor
} from './suggested-models';
import { DEFAULT_MODELS } from '$lib/domain/ai-connection';

describe('suggestedModelsFor', () => {
	it('returns Cursor CLI suggestions including the default', () => {
		const list = suggestedModelsFor('cursor-cli');
		expect(list.some((m) => m.id === DEFAULT_MODELS['cursor-cli'])).toBe(true);
		expect(list.map((m) => m.id)).toEqual(CURSOR_CLI_SUGGESTED_MODELS.map((m) => m.id));
	});

	it('returns empty for unknown providers', () => {
		expect(suggestedModelsFor('nope')).toEqual([]);
		expect(suggestedModelsFor(null)).toEqual([]);
	});
});
