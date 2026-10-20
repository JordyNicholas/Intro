import { describe, expect, it } from 'vitest';
import type { Result } from 'axe-core';
import {
	axeTargetMatches,
	formatAxeExceptions,
	formatAxeViolations,
	formatOrphanSelectors,
	harnessCellIdFromAxeTarget,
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

	it('matches hashed axe targets to data-harness-cell selectors', () => {
		const hashed =
			'div[data-harness-cell="letter-editor--default--light"] > .harness-cell__body.svelte-17os1qu > .tiptap.ProseMirror.letter-editor';
		const inferred =
			'div[data-harness-component="letter-editor"][data-harness-state="default"][data-harness-theme="paper-sheet"] > .letter-editor-surface.svelte-176l7aj > .tiptap.ProseMirror.letter-editor';
		expect(
			axeTargetMatches(
				hashed,
				'[data-harness-cell="letter-editor--default--light"] .tiptap.ProseMirror.letter-editor'
			)
		).toBe(true);
		expect(harnessCellIdFromAxeTarget(inferred)).toBe('letter-editor--default--paper-sheet');
		expect(
			axeTargetMatches(
				inferred,
				'[data-harness-cell="letter-editor--default--paper-sheet"] .tiptap.ProseMirror.letter-editor'
			)
		).toBe(true);
		expect(
			axeTargetMatches(
				hashed,
				'[data-harness-cell="letter-editor--empty--light"] .tiptap.ProseMirror.letter-editor'
			)
		).toBe(false);
		expect(
			harnessCellIdFromAxeTarget(
				'.harness-cell--span[data-harness-component="template-picker"][data-harness-span="row"]:nth-child(1) > .template-preview--interactive'
			)
		).toBeNull();
		expect(
			axeTargetMatches(
				'#harness-template-picker--default--light > .template-preview--interactive',
				'[data-harness-cell="template-picker--default--light"] .template-preview--interactive'
			)
		).toBe(true);

		const exceptions: AxeException[] = [
			{
				id: 'QA-AXE-004',
				ruleId: 'aria-input-field-name',
				routeId: 'HarnessGrid',
				selector:
					'[data-harness-cell="letter-editor--default--light"] .tiptap.ProseMirror.letter-editor',
				reason: 'U-F0-8'
			}
		];
		const { failing, orphanSelectors } = partitionAxeViolations(
			[violation({ id: 'aria-input-field-name', impact: 'serious', targets: [hashed] })],
			exceptions,
			{ routeId: 'HarnessGrid' }
		);
		expect(failing).toEqual([]);
		expect(orphanSelectors).toEqual([]);
	});

	it('matches CSS classes as whole tokens', () => {
		const cell = '[data-harness-cell="chip-btn--error--dark"]';
		expect(axeTargetMatches(`${cell} > button.chip-btn`, `${cell} .chip-btn`)).toBe(true);
		expect(axeTargetMatches(`${cell} > button.chip-btn-active`, `${cell} .chip-btn`)).toBe(false);
	});

	it('allows at most one node per exception selector', () => {
		const selector =
			'[data-harness-cell="template-picker--default--light"] .template-preview--interactive';
		const exceptions: AxeException[] = [
			{
				id: 'QA-AXE-002',
				ruleId: 'label-content-name-mismatch',
				routeId: 'HarnessGrid',
				selector,
				reason: 'one node only'
			}
		];
		const first =
			'div[data-harness-cell="template-picker--default--light"] > button.template-preview--interactive';
		const second =
			'div[data-harness-cell="template-picker--default--light"] > button.template-preview--interactive.extra';
		const { failing, allowed } = partitionAxeViolations(
			[
				violation({
					id: 'label-content-name-mismatch',
					impact: 'serious',
					targets: [first, second]
				})
			],
			exceptions,
			{ routeId: 'HarnessGrid' }
		);
		expect(allowed[0]?.nodes.map((item) => item.target)).toEqual([[first]]);
		expect(failing[0]?.nodes.map((item) => item.target)).toEqual([[second]]);
	});

	it('tries the next unused selector when the first match is already used', () => {
		const exceptions: AxeException[] = [
			{
				id: 'QA-AXE-002',
				ruleId: 'label-content-name-mismatch',
				routeId: 'HarnessGrid',
				selector: [
					'[data-harness-cell="template-picker--default--light"] .template-preview--interactive',
					'[data-harness-cell="template-picker--default--light"] .extra'
				],
				reason: 'two selectors on the same cell'
			}
		];
		const first =
			'div[data-harness-cell="template-picker--default--light"] > button.template-preview--interactive.extra';
		const second =
			'div[data-harness-cell="template-picker--default--light"] > a.template-preview--interactive.extra';
		const { failing, allowed, orphanSelectors } = partitionAxeViolations(
			[
				violation({
					id: 'label-content-name-mismatch',
					impact: 'serious',
					targets: [first, second]
				})
			],
			exceptions,
			{ routeId: 'HarnessGrid' }
		);
		expect(orphanSelectors).toEqual([]);
		expect(failing).toEqual([]);
		expect(allowed[0]?.nodes.map((item) => item.target)).toEqual([[first], [second]]);
	});
});
