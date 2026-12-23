import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	bunReleaseUrl,
	DEFAULT_BUN_VERSION,
	TRIPLE_MAP,
	verifyRuntimeFile
} from '../../../scripts/lib/bun-runtime.mjs';

const fixtureHash = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
describe('Pinned Bun runtime', () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'intro-bun-fixture-'));
	});
	afterEach(() => {
		rmSync(dir, { recursive: true, force: true });
	});
	it('pins the supported target mapping and rejects unreviewed releases', () => {
		expect(DEFAULT_BUN_VERSION).toBe('1.2.23');
		expect(
			Object.values(TRIPLE_MAP)
				.map((entry) => entry.bun)
				.sort()
		).toEqual(['darwin-aarch64', 'darwin-x64', 'linux-aarch64', 'linux-x64', 'windows-x64']);
		expect(bunReleaseUrl(DEFAULT_BUN_VERSION, 'linux-x64')).toMatch(
			/bun-v1\.2\.23\/bun-linux-x64\.zip$/
		);
		expect(() => bunReleaseUrl('1.2.24', 'linux-x64')).toThrow(/integrity manifest/);
		expect(() => bunReleaseUrl(DEFAULT_BUN_VERSION, 'unknown')).toThrow(/integrity manifest/);
	});
	it('rejects same-length mutations and truncated runtime artifacts', async () => {
		const target = join(dir, 'runtime');
		writeFileSync(target, 'abc');
		await expect(verifyRuntimeFile(target, 3, fixtureHash)).resolves.toBeUndefined();
		writeFileSync(target, 'abd');
		await expect(verifyRuntimeFile(target, 3, fixtureHash)).rejects.toThrow(/integrity/);
		writeFileSync(target, 'ab');
		await expect(verifyRuntimeFile(target, 3, fixtureHash)).rejects.toThrow(/integrity/);
	});
});
