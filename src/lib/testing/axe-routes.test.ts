import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	AXE_EXCLUDED_SURFACES,
	AXE_PAGE_ROUTES,
	AXE_ROUTE_EXCEPTIONS,
	AXE_WIZARD_NARROW_VIEWPORT
} from './axe-routes';

const root = join(import.meta.dirname, '../../..');

function excludedPageFiles(): Set<string> {
	return new Set(
		AXE_EXCLUDED_SURFACES.filter(
			(row) => row.glob.endsWith('+page.svelte') && !row.glob.includes('*')
		).map((row) => row.glob)
	);
}

function listFiles(dir: string, match: (name: string) => boolean, acc: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) {
			listFiles(full, match, acc);
		} else if (match(name)) {
			acc.push(relative(root, full).replaceAll('\\', '/'));
		}
	}
	return acc;
}

describe('Q-F0-4 axe route inventory', () => {
	it('lists every document +page.svelte exactly once', () => {
		const excluded = excludedPageFiles();
		const pages = listFiles(join(root, 'src/routes'), (name) => name === '+page.svelte').filter(
			(file) => !excluded.has(file)
		);
		const listed = AXE_PAGE_ROUTES.map((route) => route.file).sort();
		expect(new Set(listed).size).toBe(listed.length);
		expect(pages.sort()).toEqual(listed);
	});

	it('keeps excluded +page.svelte files on disk', () => {
		for (const file of excludedPageFiles()) {
			expect(existsSync(join(root, file)), file).toBe(true);
		}
	});

	it('keeps unique follow-up ids on axe exceptions', () => {
		const ids = AXE_ROUTE_EXCEPTIONS.map((row) => row.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('pins the wizard narrow axe viewport at 414px', () => {
		expect(AXE_WIZARD_NARROW_VIEWPORT).toEqual({ width: 414, height: 896 });
		expect(AXE_PAGE_ROUTES.some((route) => route.id === 'application-new')).toBe(true);
	});

	it('documents API handlers as excluded non-document surfaces', () => {
		const servers = listFiles(join(root, 'src/routes/api'), (name) => name === '+server.ts');
		expect(servers.length).toBeGreaterThan(0);
		expect(AXE_EXCLUDED_SURFACES.some((row) => row.glob === 'src/routes/api/**/+server.ts')).toBe(
			true
		);
	});
});
