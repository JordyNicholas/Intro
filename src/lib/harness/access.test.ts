import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { assertHarnessAvailable, isHarnessEnabled } from './access';

const root = resolve(import.meta.dirname, '../../..');

describe('harness access (U-F0-7b)', () => {
	it('is enabled only in dev', () => {
		expect(isHarnessEnabled(true)).toBe(true);
		expect(isHarnessEnabled(false)).toBe(false);
	});

	it('throws 404 when the route is requested outside dev', () => {
		expect(() => assertHarnessAvailable(true)).not.toThrow();
		try {
			assertHarnessAvailable(false);
			expect.unreachable('expected 404');
		} catch (err) {
			expect(isHttpError(err)).toBe(true);
			if (isHttpError(err)) {
				expect(err.status).toBe(404);
			}
		}
	});

	it('dev page load guards with $app/environment.dev', () => {
		const page = join(root, 'src/routes/dev/harness/+page.ts');
		expect(existsSync(page)).toBe(true);
		const src = readFileSync(page, 'utf8');
		expect(src).toContain("import { dev } from '$app/environment'");
		expect(src).toContain('assertHarnessAvailable(dev)');
		expect(src).toContain('prerender = false');
	});
});
