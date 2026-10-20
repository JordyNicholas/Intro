import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	CONTACT_SHEET_CELL_COUNT,
	CONTACT_SHEET_MANIFEST,
	CONTACT_SHEET_PNG,
	contactSheetManifest,
	linuxSnapshotNames
} from './contact-sheet';

const root = resolve(import.meta.dirname, '../../..');

describe('harness contact sheet', () => {
	it('fails if the committed sheet is stale versus the 144 Linux PNGs', () => {
		const snapshotDir = resolve(root, 'e2e/harness-visual.spec.ts-snapshots');
		const manifestPath = resolve(root, CONTACT_SHEET_MANIFEST);
		const sheetPath = resolve(root, CONTACT_SHEET_PNG);
		expect(linuxSnapshotNames(snapshotDir)).toHaveLength(CONTACT_SHEET_CELL_COUNT);
		expect(existsSync(sheetPath), 'run bun run test:e2e:visual:sheet').toBe(true);
		expect(existsSync(manifestPath), 'missing contact-sheet manifest').toBe(true);
		const committed = readFileSync(manifestPath, 'utf8');
		expect(contactSheetManifest(snapshotDir)).toBe(committed);
	});
});
