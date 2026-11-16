import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M3_MOTION_DURATION_MS, M3_MOTION_TOKEN_NAMES } from './m3-motion';

const root = resolve(import.meta.dirname, '../../..');
const appCss = readFileSync(resolve(root, 'src/app.css'), 'utf8');

describe('M3 motion tokens', () => {
	it('defines every easing and duration custom property on :root', () => {
		for (const name of M3_MOTION_TOKEN_NAMES) {
			expect(appCss, name).toContain(`${name}:`);
		}
		expect(appCss).toContain('--md-sys-motion-easing-standard: cubic-bezier(0.2, 0, 0, 1)');
		expect(appCss).toContain('--md-sys-motion-easing-emphasized: cubic-bezier(0.2, 0, 0, 1)');
		expect(appCss).toContain(
			'--md-sys-motion-easing-emphasized-decelerate: cubic-bezier(0.05, 0.7, 0.1, 1)'
		);
		expect(appCss).toContain(
			'--md-sys-motion-easing-emphasized-accelerate: cubic-bezier(0.3, 0, 0.8, 0.15)'
		);
		expect(appCss).toContain(`--md-sys-motion-duration-short1: ${M3_MOTION_DURATION_MS.short1}ms`);
		expect(appCss).toContain(`--md-sys-motion-duration-short4: ${M3_MOTION_DURATION_MS.short4}ms`);
		expect(appCss).toContain(
			`--md-sys-motion-duration-medium4: ${M3_MOTION_DURATION_MS.medium4}ms`
		);
		expect(appCss).toContain(`--md-sys-motion-duration-long4: ${M3_MOTION_DURATION_MS.long4}ms`);
		expect(appCss).not.toContain('cubic-bezier(0.34, 0.8, 0.34, 1)');
		expect(appCss).not.toContain('cubic-bezier(0.31, 0.94, 0.34, 1)');
	});
});
