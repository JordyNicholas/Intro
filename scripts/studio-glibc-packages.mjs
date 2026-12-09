import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// Bun's hoisted production install can retain both libc variants. linuxdeploy
// scans even unused binaries, and cannot inspect musl ELF files on Ubuntu.
const x64Variants = [
	['@libsql/linux-x64-musl', '@libsql/linux-x64-gnu/index.node'],
	[
		'@rolldown/binding-linux-x64-musl',
		'@rolldown/binding-linux-x64-gnu/rolldown-binding.linux-x64-gnu.node'
	],
	['lightningcss-linux-x64-musl', 'lightningcss-linux-x64-gnu/lightningcss.linux-x64-gnu.node']
];

/**
 * @param {string} nodeModules
 * @param {{ platform: string; arch: string; glibc?: string }} runtime
 */
export function pruneUnusedLinuxPackages(nodeModules, runtime) {
	if (runtime.platform !== 'linux' || runtime.arch !== 'x64' || !runtime.glibc) return [];

	const removed = [];
	for (const [musl, gnuBinding] of x64Variants) {
		const path = join(nodeModules, musl);
		// Never change the staged tree merely because an optional package name
		// looks unused: keep it unless its target-compatible counterpart exists.
		if (existsSync(path) && existsSync(join(nodeModules, gnuBinding))) {
			rmSync(path, { recursive: true });
			removed.push(musl);
		}
	}
	return removed;
}
