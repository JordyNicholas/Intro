/**
 * Shared Bun download metadata for sidecar fetch + docs.
 * Keep in sync with Rust `bun_runtime` URL mapping in src-tauri/src/lib.rs.
 */

export const DEFAULT_BUN_VERSION = '1.2.23';

/** @type {Record<string, { bun: string; exe?: boolean }>} */
export const TRIPLE_MAP = {
	'x86_64-unknown-linux-gnu': { bun: 'linux-x64' },
	'aarch64-unknown-linux-gnu': { bun: 'linux-aarch64' },
	'x86_64-apple-darwin': { bun: 'darwin-x64' },
	'aarch64-apple-darwin': { bun: 'darwin-aarch64' },
	'x86_64-pc-windows-msvc': { bun: 'windows-x64', exe: true }
};

export function bunReleaseUrl(version, bunPlatform) {
	return `https://github.com/oven-sh/bun/releases/download/bun-v${version}/bun-${bunPlatform}.zip`;
}

export function resolveTriple(explicit) {
	if (explicit?.trim()) return explicit.trim();
	const { execSync } = await_import_child();
	const rustInfo = execSync('rustc -vV', { encoding: 'utf8' });
	const match = /host: (\S+)/.exec(rustInfo);
	if (!match) throw new Error('Could not parse rustc host triple');
	return match[1];
}

function await_import_child() {
	return require_child_process();
}

function require_child_process() {
	// sync helper for scripts (avoid top-level await in resolveTriple callers that are sync)
	return require('node:child_process');
}
