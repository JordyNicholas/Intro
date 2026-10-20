import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exceptionSelectors } from '$lib/testing/axe';
import { HARNESS_AXE_EXCEPTIONS } from './axe-exceptions';

const gridTest = readFileSync(resolve(import.meta.dirname, './HarnessGrid.svelte.test.ts'), 'utf8');

describe('harness axe exceptions', () => {
	it('keeps the remaining named findings and points the fix at U-F0-8', () => {
		expect(HARNESS_AXE_EXCEPTIONS.map((row) => row.id)).toEqual(['QA-AXE-002']);
		expect(HARNESS_AXE_EXCEPTIONS.map((row) => row.id)).not.toContain('QA-AXE-004');
		expect(HARNESS_AXE_EXCEPTIONS.map((row) => row.id)).not.toContain('QA-AXE-005');
		expect(HARNESS_AXE_EXCEPTIONS.map((row) => row.id)).not.toContain('QA-AXE-006');
		expect(new Set(HARNESS_AXE_EXCEPTIONS.map((row) => row.id)).size).toBe(
			HARNESS_AXE_EXCEPTIONS.length
		);
		for (const row of HARNESS_AXE_EXCEPTIONS) {
			expect(row.routeId).toBe('HarnessGrid');
			expect(exceptionSelectors(row).length).toBeGreaterThan(0);
			expect(row.reason).toMatch(/U-F0-8/);
		}
	});

	it('grid component test scans the full container with the #87 helper', () => {
		expect(gridTest).toContain('axe.run(screen.container)');
		expect(gridTest).toContain('HARNESS_AXE_EXCEPTIONS');
		expect(gridTest).toContain('orphanSelectors');
		expect(gridTest).toContain('partitionAxeViolations');
	});

	it('uses data-harness-cell selectors and no svelte hashes', () => {
		for (const row of HARNESS_AXE_EXCEPTIONS) {
			for (const selector of exceptionSelectors(row)) {
				expect(selector).toContain('[data-harness-cell="');
				expect(selector).not.toMatch(/\.svelte-/i);
			}
		}
	});
});
