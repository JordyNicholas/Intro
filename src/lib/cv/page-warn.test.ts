import { describe, expect, it } from 'vitest';
import { cvOnePageWarn, estimateCvPageCount } from './page-warn';

function longCvHtml(bulletCount: number): string {
	const bullets = Array.from({ length: bulletCount }, (_, i) => {
		return `<li>Led initiative ${i + 1} across platforms with measurable impact on delivery and reliability for customers worldwide.</li>`;
	}).join('');
	return `<div data-cv-density="balanced"><h1>Jane Doe</h1><h2>Experience</h2><ul>${bullets}</ul></div>`;
}

describe('cv page warn', () => {
	it('short CV estimates one page', () => {
		const html =
			'<div><h1>Jane Doe</h1><h2>Skills</h2><p>TypeScript · SvelteKit</p></div>';
		expect(estimateCvPageCount(html, 'balanced')).toBe(1);
		expect(cvOnePageWarn(html, 'balanced')).toBeNull();
	});

	it('very long CV warns past one page', () => {
		const html = longCvHtml(40);
		expect(estimateCvPageCount(html, 'air')).toBeGreaterThan(1);
		expect(cvOnePageWarn(html, 'air')).toMatch(/one page/i);
	});

	it('compact density fits more before warning', () => {
		const html = longCvHtml(18);
		const airPages = estimateCvPageCount(html, 'air');
		const compactPages = estimateCvPageCount(html, 'compact');
		expect(compactPages).toBeLessThanOrEqual(airPages);
	});

	it('empty html does not warn', () => {
		expect(cvOnePageWarn('', 'balanced')).toBeNull();
		expect(cvOnePageWarn(undefined, 'balanced')).toBeNull();
	});
});
