import { mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Resolve a libSQL `file:` URL to an absolute filesystem path.
 * Supports `file:./data/intro.db`, `file:data/intro.db`, and `file:///…`.
 */
export function resolveLibsqlFilePath(url: string, cwd: string = process.cwd()): string | null {
	if (!url.startsWith('file:')) return null;
	const rest = url.slice('file:'.length);

	let fsPath: string;
	if (rest.startsWith('//')) {
		try {
			fsPath = fileURLToPath(url.startsWith('file://') ? url : `file://${rest}`);
		} catch {
			// file:///C:/… on some Windows parsers — strip to path-ish form
			fsPath = rest.replace(/^\/\/\//, '/').replace(/^\/\//, '');
		}
	} else {
		fsPath = rest;
	}

	return isAbsolute(fsPath) ? fsPath : resolve(cwd, fsPath);
}

/** Create parent directory for a local `file:` database URL (SQLITE_CANTOPEN if missing). */
export function ensureLibsqlFileParentDir(url: string, cwd: string = process.cwd()): void {
	const fsPath = resolveLibsqlFilePath(url, cwd);
	if (!fsPath) return;
	mkdirSync(dirname(fsPath), { recursive: true });
}
