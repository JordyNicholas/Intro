import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	AXE_EXCLUDED_SURFACES,
	AXE_JOBSPEC_NARROW_VIEWPORT,
	AXE_PAGE_ROUTES,
	AXE_ROUTE_EXCEPTIONS,
	AXE_SAMPLE_APP_ID,
	AXE_SAMPLE_CV_HTML,
	AXE_SAMPLE_LETTER_HTML,
	AXE_STORAGE_KEYS,
	AXE_TAILOR_NARROW_VIEWPORT,
	AXE_WIZARD_NARROW_VIEWPORT,
	axeManualStudioDraftState,
	axeManualStudioState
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

	it('pins the tailor/revise narrow axe viewport at 414px', () => {
		expect(AXE_TAILOR_NARROW_VIEWPORT).toEqual({ width: 414, height: 896 });
		expect(AXE_PAGE_ROUTES.some((route) => route.id === 'application-desk')).toBe(true);
	});

	it('pins the JobSpec narrow axe viewport at 414px', () => {
		expect(AXE_JOBSPEC_NARROW_VIEWPORT).toEqual({ width: 414, height: 896 });
		expect(AXE_PAGE_ROUTES.some((route) => route.id === 'application-desk')).toBe(true);
	});

	it('documents API handlers as excluded non-document surfaces', () => {
		const servers = listFiles(join(root, 'src/routes/api'), (name) => name === '+server.ts');
		expect(servers.length).toBeGreaterThan(0);
		expect(AXE_EXCLUDED_SURFACES.some((row) => row.glob === 'src/routes/api/**/+server.ts')).toBe(
			true
		);
	});

	it('seeds a synthetic CV and letter draft for the named-editor scan', () => {
		const empty = JSON.parse(
			axeManualStudioState('light')[AXE_STORAGE_KEYS.applications]
		) as Array<{
			id: string;
			cvHtml?: string;
			letterHtml?: string;
			status: string;
		}>;
		expect(empty[0]?.id).toBe(AXE_SAMPLE_APP_ID);
		expect(empty[0]?.cvHtml).toBeUndefined();
		expect(empty[0]?.letterHtml).toBeUndefined();
		expect(empty[0]?.status).toBe('ready_to_generate');

		const draft = JSON.parse(
			axeManualStudioDraftState('dark')[AXE_STORAGE_KEYS.applications]
		) as Array<{
			id: string;
			cvHtml?: string;
			letterHtml?: string;
			status: string;
		}>;
		expect(draft[0]?.id).toBe(AXE_SAMPLE_APP_ID);
		expect(draft[0]?.cvHtml).toBe(AXE_SAMPLE_CV_HTML);
		expect(draft[0]?.letterHtml).toBe(AXE_SAMPLE_LETTER_HTML);
		expect(draft[0]?.status).toBe('generated');
		expect(axeManualStudioDraftState('dark')[AXE_STORAGE_KEYS.theme]).toBe('dark');
	});
});
