/**
 * Shared Bun download metadata for sidecar fetch.
 * Keep platform mapping in sync with Rust lazy-runtime download in src-tauri/src/lib.rs.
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
