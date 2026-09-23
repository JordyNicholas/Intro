import { describe, expect, it } from 'vitest';
import {
	CLI_MODEL_PAGE_SIZE,
	cliModelFamily,
	filterCliModels,
	paginateCliModels,
	prepareCliModelList,
	sortCliModels
} from './cli-model-list';

const sample = [
	{ id: 'gpt-5.6-medium', label: 'GPT 5.6 Medium' },
	{ id: 'auto', label: 'Auto' },
	{ id: 'composer-2.5', label: 'Composer 2.5' },
	{ id: 'claude-opus-5.5-medium', label: 'Claude Opus' },
	{ id: 'claude-sonnet-5-thinking-high', label: 'Claude Sonnet Thinking' },
	{ id: 'gemini-3.5-flash', label: 'Gemini Flash' }
];

describe('filterCliModels', () => {
	it('searches id and label', () => {
		expect(filterCliModels(sample, 'opus').map((m) => m.id)).toEqual(['claude-opus-5.5-medium']);
		expect(filterCliModels(sample, 'Composer').map((m) => m.id)).toEqual(['composer-2.5']);
		expect(filterCliModels(sample, '  ')).toHaveLength(sample.length);
	});
});

describe('cliModelFamily', () => {
	it('buckets common ids', () => {
		expect(cliModelFamily('auto')).toBe('auto');
		expect(cliModelFamily('composer-2.5')).toBe('composer');
		expect(cliModelFamily('claude-opus-5.5-medium')).toBe('claude');
		expect(cliModelFamily('gpt-5.6-medium')).toBe('openai');
		expect(cliModelFamily('gemini-3.5-flash')).toBe('google');
	});
});

describe('sortCliModels', () => {
	it('sorts by name A–Z', () => {
		expect(sortCliModels(sample, 'name-asc').map((m) => m.label)).toEqual([
			'Auto',
			'Claude Opus',
			'Claude Sonnet Thinking',
			'Composer 2.5',
			'Gemini Flash',
			'GPT 5.6 Medium'
		]);
	});

	it('preserves CLI order', () => {
		expect(sortCliModels(sample, 'cli').map((m) => m.id)).toEqual(sample.map((m) => m.id));
	});

	it('groups by family then name', () => {
		expect(sortCliModels(sample, 'family').map((m) => m.id)).toEqual([
			'auto',
			'composer-2.5',
			'claude-opus-5.5-medium',
			'claude-sonnet-5-thinking-high',
			'gpt-5.6-medium',
			'gemini-3.5-flash'
		]);
	});
});

describe('paginateCliModels', () => {
	it('slices and clamps page', () => {
		const many = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, label: `M${i}` }));
		expect(paginateCliModels(many, 0, 8).items).toHaveLength(8);
		expect(paginateCliModels(many, 0, 8).pageCount).toBe(3);
		expect(paginateCliModels(many, 99, 8).page).toBe(2);
	});
});

describe('prepareCliModelList', () => {
	it('filters, sorts, then paginates', () => {
		const result = prepareCliModelList(sample, 'claude', 'name-asc', 0, CLI_MODEL_PAGE_SIZE);
		expect(result.total).toBe(2);
		expect(result.items.map((m) => m.id)).toEqual([
			'claude-opus-5.5-medium',
			'claude-sonnet-5-thinking-high'
		]);
	});
});
