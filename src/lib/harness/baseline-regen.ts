/** Snapshot dir relative to the repo root. */
export const HARNESS_LINUX_PNG_DIR = 'e2e/harness-visual.spec.ts-snapshots';

export function normalizeRegenBranch(raw: string): string {
	return raw.trim().replace(/^refs\/heads\//, '');
}

/** Destination branch for a maintainer regen. Never `main`. */
export function assertRegenBranch(raw: string): string {
	const name = normalizeRegenBranch(raw);
	if (!name) throw new Error('branch vazia');
	if (name === 'main' || name === 'origin/main') {
		throw new Error('regeneração nunca na main');
	}
	if (
		name.includes('..') ||
		name.startsWith('/') ||
		name.endsWith('/') ||
		name.includes(' ') ||
		name.includes('\\')
	) {
		throw new Error(`branch inválida: ${name}`);
	}
	return name;
}

export function isHarnessLinuxPng(path: string): boolean {
	const posix = path.replaceAll('\\', '/');
	if (!posix.startsWith(`${HARNESS_LINUX_PNG_DIR}/`)) return false;
	const base = posix.slice(HARNESS_LINUX_PNG_DIR.length + 1);
	if (!base || base.includes('/')) return false;
	return base.endsWith('-linux.png');
}

export function selectHarnessLinuxPngs(paths: readonly string[]): string[] {
	return paths.filter(isHarnessLinuxPng);
}
