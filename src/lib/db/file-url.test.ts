import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ensureLibsqlFileParentDir, resolveLibsqlFilePath } from './file-url';

describe('resolveLibsqlFilePath', () => {
	it('resolves relative file:./ paths against cwd', () => {
		expect(resolveLibsqlFilePath('file:./data/intro.db', '/repo')).toBe(
			join('/repo', 'data', 'intro.db')
		);
	});

	it('resolves relative file: paths without ./', () => {
		expect(resolveLibsqlFilePath('file:data/intro.db', '/repo')).toBe(
			join('/repo', 'data', 'intro.db')
		);
	});

	it('returns null for non-file URLs', () => {
		expect(resolveLibsqlFilePath('libsql://example.turso.io')).toBeNull();
	});
});

describe('ensureLibsqlFileParentDir', () => {
	let root: string;

	afterEach(() => {
		if (root) rmSync(root, { recursive: true, force: true });
	});

	it('creates missing parent directories for file:./ databases', () => {
		root = mkdtempSync(join(tmpdir(), 'intro-db-'));
		const url = 'file:./data/intro.db';
		ensureLibsqlFileParentDir(url, root);
		expect(statSync(join(root, 'data')).isDirectory()).toBe(true);
	});

	it('is a no-op when the parent already exists', () => {
		root = mkdtempSync(join(tmpdir(), 'intro-db-'));
		mkdirSync(join(root, 'data'), { recursive: true });
		ensureLibsqlFileParentDir('file:./data/intro.db', root);
		expect(statSync(join(root, 'data')).isDirectory()).toBe(true);
	});
});
