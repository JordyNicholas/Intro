#!/usr/bin/env bun
/**
 * Copy the adapter-node `build/` output into Tauri resources for packaged shells.
 * Run after `bun run build:desktop`.
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { verifyPackagedStudio } from './lib/verify-packaged-studio.mjs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');
const buildDir = join(root, 'build');
const outDir = join(root, 'src-tauri', 'resources', 'studio');

if (!existsSync(buildDir)) {
	console.error('Missing build/. Run: bun run build:desktop');
	process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
cpSync(buildDir, outDir, { recursive: true });

// Adapter-node intentionally leaves production packages external, including libsql's
// platform binary. Stage exactly the locked production dependencies for this runner.
for (const file of ['package.json', 'bun.lock']) {
	copyFileSync(join(root, file), join(outDir, file));
}
const install = spawnSync(
	process.execPath,
	['install', '--production', '--frozen-lockfile', '--ignore-scripts', '--linker=hoisted'],
	{ cwd: outDir, stdio: 'inherit' }
);
if (install.error) throw install.error;
if (install.status !== 0) throw new Error('Unable to stage the locked Studio dependencies');
// The staged server never executes npm shims; exclude their platform-specific links.
rmSync(join(outDir, 'node_modules', '.bin'), { recursive: true, force: true });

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

await verifyPackagedStudio(outDir);

console.log(`Packaged studio resources → ${outDir}`);
