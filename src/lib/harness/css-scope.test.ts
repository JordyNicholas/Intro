import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	declarationsForSelector,
	forbiddenHarnessCellBodySelectors,
	harnessSelectorReachesCellBodyDescendants,
	isHarnessChromeCompound,
	isHarnessSpecimenHookSelector,
	splitCssSelector
} from './css-rules';

const harnessDir = resolve(import.meta.dirname);
const pageCss = readFileSync(resolve(harnessDir, 'page.css'), 'utf8');
const gridCss = readFileSync(resolve(harnessDir, 'grid.css'), 'utf8');

describe('harness CSS must not reach .harness-cell__body descendants', () => {
	it('flags a generic .harness-page p leak and allows page chrome', () => {
		expect(harnessSelectorReachesCellBodyDescendants('.harness-page p')).toBe(true);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-page h1')).toBe(true);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-page fieldset')).toBe(true);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-page legend')).toBe(true);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-cell p')).toBe(true);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-cell__body p')).toBe(true);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-cell__caption span')).toBe(false);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-page > p')).toBe(false);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-page__lead')).toBe(false);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-cell__caption')).toBe(false);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-cell__body')).toBe(false);
		expect(harnessSelectorReachesCellBodyDescendants('.harness-cell[hidden]')).toBe(false);
	});

	it('treats data-harness-state/component descendant pins as specimen hooks, not chrome leaks', () => {
		expect(
			isHarnessSpecimenHookSelector(
				".harness-cell[data-harness-state='focus'] .btn-primary:not(:disabled)"
			)
		).toBe(true);
		expect(
			harnessSelectorReachesCellBodyDescendants(
				".harness-cell[data-harness-component='sample-cv-dialog'] .sample-cv-dialog"
			)
		).toBe(false);
		expect(
			harnessSelectorReachesCellBodyDescendants(
				"[data-harness-state='hover'] .theme-toggle:not(:disabled)::before"
			)
		).toBe(false);
	});

	it('fails if page.css or grid.css chrome selects inside the cell body', () => {
		expect(pageCss).not.toContain('.harness-page p');
		expect(pageCss).not.toContain('.harness-page h1');
		expect(forbiddenHarnessCellBodySelectors(pageCss)).toEqual([]);
		expect(forbiddenHarnessCellBodySelectors(gridCss)).toEqual([]);
		const caption = declarationsForSelector(gridCss, '.harness-cell__caption');
		expect(caption['letter-spacing']).toBeUndefined();
		expect(isHarnessChromeCompound('.harness-page__kicker')).toBe(true);
		expect(splitCssSelector('.harness-page > p')).toEqual({
			compounds: ['.harness-page', 'p'],
			combinators: ['>']
		});

		const cssFiles = readdirSync(harnessDir).filter((name) => name.endsWith('.css'));
		const leaks = cssFiles.flatMap((name) => {
			const css = readFileSync(resolve(harnessDir, name), 'utf8');
			return forbiddenHarnessCellBodySelectors(css).map((sel) => `${name}: ${sel}`);
		});
		expect(leaks, leaks.join('\n')).toEqual([]);
	});
});
