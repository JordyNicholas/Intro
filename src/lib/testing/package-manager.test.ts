import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

function read(relative: string): string {
	return readFileSync(join(root, relative), 'utf8');
}

describe('package manager lock', () => {
	it('does not keep a residual npm package-lock.json at the repo root', () => {
		expect(existsSync(join(root, 'package-lock.json'))).toBe(false);
		expect(existsSync(join(root, 'bun.lock'))).toBe(true);
	});

	it('CI, desktop build, and Tauri do not reference npm ci or package-lock.json', () => {
		const files = [
			'.github/workflows/ci.yml',
			'.github/workflows/desktop-build.yml',
			'.github/workflows/baseline-regen.yml',
			'src-tauri/tauri.conf.json'
		];
		for (const file of files) {
			const text = read(file);
			expect(text, file).not.toMatch(/npm ci/);
			expect(text, file).not.toMatch(/package-lock\.json/);
		}
		expect(read('.github/workflows/ci.yml')).toMatch(/bun install --frozen-lockfile/);
		expect(read('.github/workflows/desktop-build.yml')).toMatch(/bun install --frozen-lockfile/);
		expect(read('src-tauri/tauri.conf.json')).toMatch(/bun run/);
	});
});
