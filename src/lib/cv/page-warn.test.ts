import { describe, expect, it } from 'vitest';
import { cvLikelyOverLimit, estimateCvPageCount } from './page-warn';

function longCvHtml(bulletCount: number): string {
	const bullets = Array.from({ length: bulletCount }, (_, i) => {
		return `<li>Led initiative ${i + 1} across platforms with measurable impact on delivery and reliability for customers worldwide.</li>`;
	}).join('');
	return `<div data-cv-density="balanced"><h1>Jane Doe</h1><h2>Experience</h2><ul>${bullets}</ul></div>`;
}

describe('cv page warn', () => {
	it('short CV estimates one page', () => {
		const html = '<div><h1>Jane Doe</h1><h2>Skills</h2><p>TypeScript · SvelteKit</p></div>';
		expect(estimateCvPageCount(html, 'balanced')).toBe(1);
		expect(cvLikelyOverLimit(html, 'balanced')).toBe(false);
	});

	it('distinguishes the two-page cap from the one-page preference', () => {
		const html = longCvHtml(90);
		expect(estimateCvPageCount(html, 'air')).toBeGreaterThan(1);
		expect(cvLikelyOverLimit(html, 'air')).toBe(true);
		expect(estimateCvPageCount(longCvHtml(28), 'air')).toBe(2);
		expect(cvLikelyOverLimit(longCvHtml(28), 'air', 'harvard-college')).toBe(false);
	});

	it('compact density fits more before warning', () => {
		const html = longCvHtml(18);
		const airPages = estimateCvPageCount(html, 'air');
		const compactPages = estimateCvPageCount(html, 'compact');
		expect(compactPages).toBeLessThanOrEqual(airPages);
	});

	it('empty html does not warn', () => {
		expect(cvLikelyOverLimit('', 'balanced')).toBe(false);
		expect(cvLikelyOverLimit(undefined, 'balanced')).toBe(false);
	});
});
