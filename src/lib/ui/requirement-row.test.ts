import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	requirementCitations,
	requirementStatusCopy,
	requirementStatusFromFit,
	requirementStatusLabel
} from './requirement-row';

const row = readFileSync(
	resolve(import.meta.dirname, '../components/RequirementStatusRow.svelte'),
	'utf8'
);

describe('requirement-row contract', () => {
	it('keeps the shared slice-1 props on RequirementStatusRow', () => {
		expect(row).toContain('requirement: string');
		expect(row).toContain('status: RequirementStatus');
		expect(row).toContain('citation?: RequirementCitationInput');
		expect(row).toContain('action?: RequirementAction | null');
		expect(row).toContain('<li');
		expect(row).toContain('aria-hidden="true"');
		expect(row).toContain('requirement-row__status-text');
		expect(row).not.toContain('statusLabel:');
		expect(row).not.toMatch(/\bterm: string/);
		expect(row).not.toContain('children?:');
	});

	it('normalizes a string, object, or list of profile citations', () => {
		expect(requirementCitations(null)).toEqual([]);
		expect(requirementCitations('TypeScript')).toEqual([{ quote: 'TypeScript' }]);
		expect(requirementCitations({ quote: 'Node.js', source: 'Skills' })).toEqual([
			{ quote: 'Node.js', source: 'Skills' }
		]);
		expect(
			requirementCitations([
				'GraphQL',
				{ quote: 'TypeScript', source: 'Skills' },
				{ quote: '  ', source: 'Summary' }
			])
		).toEqual([{ quote: 'GraphQL' }, { quote: 'TypeScript', source: 'Skills' }]);
	});

	it('labels covered / partial / gap in both languages', () => {
		const en = requirementStatusCopy('en');
		const pt = requirementStatusCopy('pt');
		expect(requirementStatusFromFit('evidenced')).toBe('covered');
		expect(requirementStatusFromFit('weak')).toBe('partial');
		expect(requirementStatusFromFit('not_found')).toBe('gap');
		expect(requirementStatusLabel('covered', en)).toBe('Covered');
		expect(requirementStatusLabel('partial', en)).toBe('Partial');
		expect(requirementStatusLabel('gap', en)).toBe('Gap');
		expect(requirementStatusLabel('covered', pt)).toBe('Coberto');
		expect(requirementStatusLabel('partial', pt)).toBe('Parcial');
		expect(requirementStatusLabel('gap', pt)).toBe('Em falta');
	});
});
