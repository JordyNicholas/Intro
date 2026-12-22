/** Shared pinned Bun runtime manifest (also embedded by the native launcher). */
import { createHash } from 'node:crypto';
import { createReadStream, lstatSync, readFileSync } from 'node:fs';

/** @type {{version: string, targets: Record<string, {bun: string, exe: string, archiveSha256: string, archiveBytes: number, binarySha256: string, binaryBytes: number}>}} */
const manifest = JSON.parse(
	readFileSync(new URL('../../src-tauri/bun-runtime.json', import.meta.url), 'utf8')
);
export const DEFAULT_BUN_VERSION = manifest.version;
export const TRIPLE_MAP = manifest.targets;

/** @param {string} version @param {string} bunPlatform */
export function bunReleaseUrl(version, bunPlatform) {
	if (
		version !== DEFAULT_BUN_VERSION ||
		!Object.values(TRIPLE_MAP).some((entry) => entry.bun === bunPlatform)
	) {
		throw new Error('Bun runtime has no pinned integrity manifest for this release and platform.');
	}
	return `https://github.com/oven-sh/bun/releases/download/bun-v${version}/bun-${bunPlatform}.zip`;
}

/** @param {string} path @param {number} bytes @param {string} sha256 */
export async function verifyRuntimeFile(path, bytes, sha256) {
	const info = lstatSync(path);
	if (!info.isFile() || info.size !== bytes || !/^[a-f0-9]{64}$/.test(sha256)) {
		throw new Error('Bun runtime integrity verification failed.');
	}
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	if (hash.digest('hex') !== sha256) throw new Error('Bun runtime integrity verification failed.');
}
