#!/usr/bin/env bun
/**
 * Copy the adapter-node `build/` output into Tauri resources for packaged shells.
 * Run after `bun run build:desktop`.
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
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
