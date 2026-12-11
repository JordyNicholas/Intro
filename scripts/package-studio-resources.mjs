#!/usr/bin/env bun
/**
 * Stage the adapter-node output and its locked runtime dependencies for Tauri.
 * Run after bun run build:desktop, on the installer target platform.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pruneUnusedLinuxPackages } from './studio-glibc-packages.mjs';

const root = resolve(import.meta.dir, '..');
const buildDir = join(root, 'build');
const outDir = join(root, 'src-tauri', 'resources', 'studio');

function removeInstallMetadata(dir) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (basename(dir) === 'node_modules' && ['.bin', '.cache'].includes(entry.name)) {
			rmSync(path, { recursive: true, force: true });
		} else if (entry.isDirectory()) {
			removeInstallMetadata(path);
		}
	}
}

if (!existsSync(join(buildDir, 'index.js'))) {
	console.error('Missing build/index.js. Run: bun run build:desktop');
	process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
try {
	mkdirSync(outDir, { recursive: true });
	cpSync(buildDir, outDir, { recursive: true });

	// adapter-node externalizes package.json dependencies. Install from the
	// repository lockfile at build time, not in the user's installed app.
	for (const file of ['package.json', 'bun.lock']) cpSync(join(root, file), join(outDir, file));
	const install = spawnSync(
		process.execPath,
		[
			'install',
			'--production',
			'--frozen-lockfile',
			'--ignore-scripts',
			'--linker=hoisted',
			'--backend=copyfile'
		],
		{ cwd: outDir, stdio: 'inherit' }
	);
	if (install.error) throw install.error;
	if (install.status !== 0)
		throw new Error(`Production dependency install failed (${install.status ?? install.signal}).`);

	// Not part of module resolution: Bun's install cache and CLI shims can
	// contain links to build-machine paths, which must not enter the installer.
	const nodeModules = join(outDir, 'node_modules');
	removeInstallMetadata(nodeModules);
	if (process.platform === 'linux' && process.arch === 'x64') {
		const removed = pruneUnusedLinuxPackages(nodeModules, {
			platform: process.platform,
			arch: process.arch,
			glibc: process.report?.getReport?.().header?.glibcVersionRuntime
		});
		if (removed.length) console.log(`Excluded ${removed.length} unused musl packages from Studio.`);
	}
	rmSync(join(outDir, 'bun.lock'));

	writeFileSync(
		join(outDir, 'intro-studio.json'),
		JSON.stringify(
			{
				port: 4317,
				host: '127.0.0.1',
				origin: 'http://127.0.0.1:4317',
				entry: 'index.js'
			},
			null,
			2
		) + '\n'
	);
	console.log(`Packaged studio resources → ${outDir}`);
} catch (error) {
	rmSync(outDir, { recursive: true, force: true });
	throw error;
}
