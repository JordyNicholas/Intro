import { describe, expect, it } from 'vitest';
import type { Result } from 'axe-core';
import {
	formatAxeExceptions,
	formatAxeViolations,
	isFailingAxeImpact,
	partitionAxeViolations,
	type AxeException
} from './axe';

function violation(partial: {
	id: string;
	impact: Result['impact'];
	help?: string;
	helpUrl?: string;
	target?: string;
}): Result {
	return {
		id: partial.id,
		impact: partial.impact,
		help: partial.help ?? `${partial.id} help`,
		helpUrl: partial.helpUrl ?? `https://dequeuniversity.com/rules/axe/4.14/${partial.id}`,
		description: '',
		tags: [],
		nodes: [
			{
				html: '<button></button>',
				target: [partial.target ?? 'button.theme-toggle'],
				any: [],
				all: [],
				none: []
			}
		]
	};
}

describe('axe helper', () => {
	it('treats only serious and critical as failing impacts', () => {
		expect(isFailingAxeImpact('critical')).toBe(true);
		expect(isFailingAxeImpact('serious')).toBe(true);
		expect(isFailingAxeImpact('moderate')).toBe(false);
		expect(isFailingAxeImpact('minor')).toBe(false);
		expect(isFailingAxeImpact(null)).toBe(false);
	});

	it('prints rule, target, and help for each violation', () => {
		const text = formatAxeViolations([
			violation({
				id: 'button-name',
				impact: 'critical',
				help: 'Buttons must have discernible text',
				target: 'button.theme-toggle'
			})
		]);
		expect(text).toContain('[critical] button-name: Buttons must have discernible text');
		expect(text).toContain('target: button.theme-toggle');
		expect(text).toContain('help: https://dequeuniversity.com/rules/axe/4.14/button-name');
	});

	it('waives a named exception on the matching route and reports stale rows', () => {
		const exceptions: AxeException[] = [
			{
				id: 'QA-AXE-001',
				ruleId: 'color-contrast',
				routeId: 'landing',
				reason: 'synthetic waiver for the helper test'
			},
			{
				id: 'QA-AXE-002',
				ruleId: 'label',
				routeId: 'landing',
				reason: 'no longer present'
			}
		];
		const { failing, allowed, staleExceptions } = partitionAxeViolations(
			[
				violation({ id: 'color-contrast', impact: 'serious' }),
				violation({ id: 'button-name', impact: 'critical' }),
				violation({ id: 'region', impact: 'moderate' })
			],
			exceptions,
			{ routeId: 'landing', theme: 'light' }
		);
		expect(allowed.map((item) => item.id)).toEqual(['color-contrast']);
		expect(failing.map((item) => item.id)).toEqual(['button-name']);
		expect(staleExceptions.map((item) => item.id)).toEqual(['QA-AXE-002']);
		expect(formatAxeExceptions(staleExceptions)).toContain('QA-AXE-002: label @ landing');
	});
});
