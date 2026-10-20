import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	cssRules,
	declarationsForSelector,
	HARNESS_BODY_FONT_RESET,
	isApprovedHarnessSelector,
	isHarnessClassCompound,
	splitCssSelector,
	unapprovedHarnessSelectors
} from './css-rules';

const harnessDir = resolve(import.meta.dirname);
const root = resolve(harnessDir, '../../..');
const pageCss = readFileSync(resolve(harnessDir, 'page.css'), 'utf8');
const gridCss = readFileSync(resolve(harnessDir, 'grid.css'), 'utf8');
const appCss = readFileSync(resolve(root, 'src/app.css'), 'utf8');

describe('harness CSS selector allowlist', () => {
	it('rejects leak patterns the previous detector missed', () => {
		expect(isApprovedHarnessSelector('.paper-sheet p')).toBe(false);
		expect(isApprovedHarnessSelector('[data-harness-theme] p')).toBe(false);
		expect(isApprovedHarnessSelector('[data-harness-cell] p')).toBe(false);
		expect(isApprovedHarnessSelector('*')).toBe(false);
		expect(isApprovedHarnessSelector('div p')).toBe(false);
		expect(isApprovedHarnessSelector("[data-harness-state='hover'] .btn-primary")).toBe(false);
		expect(
			isApprovedHarnessSelector("[data-harness-component='sample-cv-dialog'] .sample-cv-dialog")
		).toBe(false);
		expect(isApprovedHarnessSelector('.harness-cell[data-harness-component="letter-editor"]')).toBe(
			false
		);
		expect(
			isApprovedHarnessSelector('.harness-cell[data-harness-state="focus"] .btn-primary')
		).toBe(false);
		expect(unapprovedHarnessSelectors('@layer x { .harness-cell__body p { margin: 0 } }')).toEqual([
			'.harness-cell__body p'
		]);
		expect(
			unapprovedHarnessSelectors(
				'@container (min-width: 1px) { .harness-cell__body p { margin: 0 } }'
			)
		).toEqual(['.harness-cell__body p']);
	});

	it('allows chrome and pin subjects, including nested at-rules of chrome', () => {
		expect(isApprovedHarnessSelector('.harness-page__lead')).toBe(true);
		expect(isApprovedHarnessSelector('.harness-cell[hidden]')).toBe(true);
		expect(isApprovedHarnessSelector('.harness-cell__body')).toBe(true);
		expect(isApprovedHarnessSelector('.harness-pin-hover.btn-primary:not(:disabled)::after')).toBe(
			true
		);
		expect(isApprovedHarnessSelector('.harness-pin-contained.sample-cv-dialog')).toBe(true);
		expect(unapprovedHarnessSelectors('@layer x { .harness-page { width: 1152px } }')).toEqual([]);
		expect(isHarnessClassCompound('.harness-cell--h-dialog')).toBe(true);
		expect(splitCssSelector('.harness-page > p')).toEqual({
			compounds: ['.harness-page', 'p'],
			combinators: ['>']
		});
		expect(isApprovedHarnessSelector('.harness-page > p')).toBe(false);
	});

	it('fails if any harness stylesheet has an unapproved selector', () => {
		expect(pageCss).not.toContain('.harness-page p');
		expect(gridCss).not.toMatch(/\[data-harness-(?:state|component)/);
		const caption = declarationsForSelector(gridCss, '.harness-cell__caption');
		expect(caption['letter-spacing']).toBeUndefined();
		const body = declarationsForSelector(gridCss, '.harness-cell__body');
		expect(body['line-height']).toBe(HARNESS_BODY_FONT_RESET['line-height']);
		expect(body['letter-spacing']).toBe(HARNESS_BODY_FONT_RESET['letter-spacing']);
		const appBody = declarationsForSelector(appCss, 'body');
		expect(body['line-height']).toBe(appBody['line-height']);
		expect(body['letter-spacing']).toBe(appBody['letter-spacing']);
		expect(body['font-family']).toBe(appBody['font-family']);

		const cssFiles = readdirSync(harnessDir).filter((name) => name.endsWith('.css'));
		const leaks = cssFiles.flatMap((name) => {
			const css = readFileSync(resolve(harnessDir, name), 'utf8');
			return unapprovedHarnessSelectors(css).map((sel) => `${name}: ${sel}`);
		});
		expect(leaks, leaks.join('\n')).toEqual([]);
		expect(
			cssRules('@layer x { .harness-cell__body p { margin: 0 } }').map((r) => r.selectors)
		).toEqual([['.harness-cell__body p']]);
	});
});
