import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const CONTACT_SHEET_PNG = 'e2e/harness-visual-contact-sheet.png';
export const CONTACT_SHEET_MANIFEST = 'e2e/harness-visual-contact-sheet.manifest';
export const CONTACT_SHEET_CELL_COUNT = 144;

export function linuxSnapshotNames(snapshotDir: string): string[] {
	return readdirSync(snapshotDir)
		.filter((name) => name.endsWith('-linux.png') && !name.startsWith('.'))
		.sort();
}

export function contactSheetManifest(snapshotDir: string): string {
	const names = linuxSnapshotNames(snapshotDir);
	const lines = names.map((name) => {
		const bytes = readFileSync(resolve(snapshotDir, name));
		const hash = createHash('sha256').update(bytes).digest('hex');
		return `${name} ${hash}`;
	});
	return `${lines.join('\n')}\n`;
}
