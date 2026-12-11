import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pruneUnusedLinuxPackages } from '../../../scripts/studio-glibc-packages.mjs';

describe('desktop package libc variants', () => {
	let modules: string;

	beforeEach(() => {
		modules = mkdtempSync(join(tmpdir(), 'intro-libc-'));
	});
	afterEach(() => rmSync(modules, { recursive: true, force: true }));

	const glibc = { platform: 'linux', arch: 'x64', glibc: '2.35' };
	const pairs = [
		['@libsql/linux-x64-musl/index.node', '@libsql/linux-x64-gnu/index.node'],
		[
			'@rolldown/binding-linux-x64-musl/rolldown-binding.linux-x64-musl.node',
			'@rolldown/binding-linux-x64-gnu/rolldown-binding.linux-x64-gnu.node'
		],
		[
			'lightningcss-linux-x64-musl/lightningcss.linux-x64-musl.node',
			'lightningcss-linux-x64-gnu/lightningcss.linux-x64-gnu.node'
		]
	];
	function put(path: string) {
		const file = join(modules, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, '');
	}

	it('keeps the compatible bindings and removes only paired incompatible variants', () => {
		for (const pair of pairs) for (const file of pair) put(file);
		put('other-native-addon/index.node');
		expect(pruneUnusedLinuxPackages(modules, glibc)).toEqual(pairs.map(([musl]) => dirname(musl)));
		for (const [musl, gnu] of pairs) {
			expect(existsSync(join(modules, musl))).toBe(false);
			expect(existsSync(join(modules, gnu))).toBe(true);
		}
		expect(existsSync(join(modules, 'other-native-addon/index.node'))).toBe(true);
	});

	it.each([
		glibc,
		{ platform: 'linux', arch: 'x64' },
		{ platform: 'linux', arch: 'arm64', glibc: '2.35' },
		{ platform: 'win32', arch: 'x64', glibc: '2.35' }
	])('does not remove a variant when the counterpart is missing (%j)', (runtime) => {
		const [musl] = pairs[0];
		put(musl);
		expect(pruneUnusedLinuxPackages(modules, runtime)).toEqual([]);
		expect(existsSync(join(modules, musl))).toBe(true);
	});

	it.each([
		{ platform: 'linux', arch: 'x64' },
		{ platform: 'linux', arch: 'arm64', glibc: '2.35' },
		{ platform: 'win32', arch: 'x64', glibc: '2.35' }
	])('leaves packages untouched on other targets (%j)', (runtime) => {
		for (const pair of pairs) for (const file of pair) put(file);
		expect(pruneUnusedLinuxPackages(modules, runtime)).toEqual([]);
		for (const [musl] of pairs) expect(existsSync(join(modules, musl))).toBe(true);
	});
});
