import { describe, expect, it } from 'vitest';
import type { Result } from 'axe-core';
import {
	formatAxeExceptions,
	formatAxeViolations,
	formatOrphanSelectors,
	isFailingAxeImpact,
	partitionAxeViolations,
	type AxeException
} from './axe';

function node(target: string): Result['nodes'][number] {
	return {
		html: '<button></button>',
		target: [target],
		any: [],
		all: [],
		none: []
	};
}

function violation(partial: {
	id: string;
	impact: Result['impact'];
	help?: string;
	helpUrl?: string;
	targets: string[];
}): Result {
	return {
		id: partial.id,
		impact: partial.impact,
		help: partial.help ?? `${partial.id} help`,
		helpUrl: partial.helpUrl ?? `https://dequeuniversity.com/rules/axe/4.14/${partial.id}`,
		description: '',
		tags: [],
		nodes: partial.targets.map(node)
	};
}

const listed = 'button.theme-toggle';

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
				targets: [listed]
			})
		]);
		expect(text).toContain('[critical] button-name: Buttons must have discernible text');
		expect(text).toContain(`target: ${listed}`);
		expect(text).toContain('help: https://dequeuniversity.com/rules/axe/4.14/button-name');
	});

	it('passes a listed node', () => {
		const exceptions: AxeException[] = [
			{
				id: 'QA-AXE-001',
				ruleId: 'color-contrast',
				routeId: 'landing',
				selector: listed,
				reason: 'synthetic waiver for the helper test'
			}
		];
		const { failing, allowed, orphanSelectors } = partitionAxeViolations(
			[violation({ id: 'color-contrast', impact: 'serious', targets: [listed] })],
			exceptions,
			{ routeId: 'landing', theme: 'light' }
		);
		expect(failing).toEqual([]);
		expect(orphanSelectors).toEqual([]);
		expect(allowed.map((item) => item.id)).toEqual(['color-contrast']);
		expect(allowed[0]?.nodes.map((item) => item.target)).toEqual([[listed]]);
	});

	it('fails a new node on the same rule and route', () => {
		const extra = 'a.unlisted';
		const exceptions: AxeException[] = [
			{
				id: 'QA-AXE-001',
				ruleId: 'color-contrast',
				routeId: 'landing',
				selector: listed,
				reason: 'covers only the toggle'
			}
		];
		const { failing, allowed, orphanSelectors } = partitionAxeViolations(
			[violation({ id: 'color-contrast', impact: 'serious', targets: [listed, extra] })],
			exceptions,
			{ routeId: 'landing', theme: 'light' }
		);
		expect(orphanSelectors).toEqual([]);
		expect(allowed[0]?.nodes.map((item) => item.target)).toEqual([[listed]]);
		expect(failing.map((item) => item.id)).toEqual(['color-contrast']);
		expect(failing[0]?.nodes.map((item) => item.target)).toEqual([[extra]]);
	});

	it('fails an orphan selector with no matching node', () => {
		const exceptions: AxeException[] = [
			{
				id: 'QA-AXE-001',
				ruleId: 'color-contrast',
				routeId: 'landing',
				selector: [listed, 'button.gone'],
				reason: 'one selector no longer present'
			}
		];
		const { failing, allowed, orphanSelectors } = partitionAxeViolations(
			[violation({ id: 'color-contrast', impact: 'serious', targets: [listed] })],
			exceptions,
			{ routeId: 'landing', theme: 'light' }
		);
		expect(failing).toEqual([]);
		expect(allowed[0]?.nodes.map((item) => item.target)).toEqual([[listed]]);
		expect(orphanSelectors.map((row) => row.selector)).toEqual(['button.gone']);
		expect(formatOrphanSelectors(orphanSelectors)).toContain(
			'QA-AXE-001: orphan selector button.gone @ landing'
		);
		expect(formatAxeExceptions(exceptions)).toContain(listed);
	});
});
