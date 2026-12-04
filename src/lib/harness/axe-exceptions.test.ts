import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HARNESS_AXE_EXCEPTIONS } from './axe-exceptions';

const gridTest = readFileSync(resolve(import.meta.dirname, './HarnessGrid.svelte.test.ts'), 'utf8');

describe('harness axe exceptions', () => {
	it('has no remaining harness accessibility waivers', () => {
		expect(HARNESS_AXE_EXCEPTIONS).toEqual([]);
	});

	it('grid component test scans the full container with the #87 helper', () => {
		expect(gridTest).toContain('axe.run(screen.container)');
		expect(gridTest).toContain('HARNESS_AXE_EXCEPTIONS');
		expect(gridTest).toContain('orphanSelectors');
		expect(gridTest).toContain('partitionAxeViolations');
	});
});
